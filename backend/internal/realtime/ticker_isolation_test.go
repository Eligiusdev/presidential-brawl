package realtime

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
	sim "github.com/presidential-brawl/engine"
	"github.com/presidential-brawl/server/contract"
	rooms "github.com/presidential-brawl/server/internal/room"
)

type gatedSocket struct {
	net.Conn
	blocked *atomic.Bool
	entered chan struct{}
	release chan struct{}
	once    sync.Once
}

func (c *gatedSocket) Write(data []byte) (int, error) {
	if c.blocked.Load() {
		c.once.Do(func() { close(c.entered) })
		<-c.release
	}
	return c.Conn.Write(data)
}

type gatedListener struct {
	net.Listener
	gate *gatedSocket
}

func (l gatedListener) Accept() (net.Conn, error) {
	// Each fixture performs exactly one successful WebSocket connection.
	conn, err := l.Listener.Accept()
	if err != nil {
		return nil, err
	}
	l.gate.Conn = conn
	return l.gate, nil
}

func tickerSocket(t *testing.T) (*rooms.Client, *websocket.Conn, *gatedSocket, func()) {
	t.Helper()
	gate := &gatedSocket{
		blocked: &atomic.Bool{},
		entered: make(chan struct{}),
		release: make(chan struct{}),
	}
	var once sync.Once
	release := func() { once.Do(func() { close(gate.release) }) }
	connected := make(chan *rooms.Client, 1)
	server := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ws, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		connected <- rooms.NewClient(ws)
	}))
	server.Listener = gatedListener{Listener: server.Listener, gate: gate}
	server.Start()
	t.Cleanup(server.Close)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	peer, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = peer.CloseNow() })
	select {
	case client := <-connected:
		t.Cleanup(func() {
			release()
			client.Stop()
			_ = client.Conn().CloseNow()
		})
		return client, peer, gate, release
	case <-ctx.Done():
		t.Fatal(ctx.Err())
		return nil, nil, nil, nil
	}
}

func tickerRoom(t *testing.T, reg *rooms.Registry, client *rooms.Client) *rooms.Room {
	t.Helper()
	match, err := sim.NewOnlineMatch([]string{"bolivar", "lincoln"}, 0, 7)
	if err != nil {
		t.Fatal(err)
	}
	room := reg.Create(2, "ffa", 1, false)
	room.RoundID = 1
	room.Match = match
	room.MatchSlots = []int{0, 1}
	room.Players[0] = &rooms.Player{WS: client}
	room.Players[1] = &rooms.Player{}
	match.OnEnd = func(standings []int) { room.Standings = standings }
	return room
}

func assertTickNotBlocked(t *testing.T, reg *rooms.Registry, healthy *rooms.Room, release func()) {
	t.Helper()
	start := time.Now()
	done := make(chan struct{})
	go func() {
		tickRooms(reg, stepMS)
		close(done)
	}()
	select {
	case <-done:
		t.Logf("ticker returned in %s while socket still blocked", time.Since(start))
	case <-time.After(250 * time.Millisecond):
		release()
		<-done
		t.Fatal("room blocked the shared simulation ticker for at least 250 ms")
	}
	if healthy.Match.Frame != 1 {
		t.Fatalf("unrelated room did not advance: frame %d", healthy.Match.Frame)
	}
}

func TestSlowFinalStandingsDoNotBlockOtherRooms(t *testing.T) {
	reg := rooms.NewRegistry()
	slow, peer, gate, release := tickerSocket(t)
	other, _, _, _ := tickerSocket(t)
	final := tickerRoom(t, reg, slow)
	final.Match.Fighters[1].Stocks = 0
	final.Match.Fighters[1].Dead = 999
	healthy := tickerRoom(t, reg, other)

	gate.blocked.Store(true)
	// Occupy the socket writer ahead of match-end publication.
	slow.QueueSnapshot(websocket.MessageBinary, []byte("previous visual frame"))
	select {
	case <-gate.entered:
	case <-time.After(time.Second):
		t.Fatal("could not block the socket writer")
	}
	assertTickNotBlocked(t, reg, healthy, release)
	release()

	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	for {
		kind, packet, err := peer.Read(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if kind == websocket.MessageText {
			var state contract.RoomState
			if err := json.Unmarshal(packet, &state); err != nil {
				t.Fatal(err)
			}
			if state.Code != final.Code || state.RoundID != 1 || state.Revision == 0 || !slices.Equal(state.Standings, []int{0, 1}) {
				t.Fatalf("incorrect final room update: %+v", state)
			}
			break
		}
	}
}

func TestSlowExpiredRoomCloseDoesNotBlockOtherRooms(t *testing.T) {
	reg := rooms.NewRegistry()
	slow, peer, gate, release := tickerSocket(t)
	other, _, _, _ := tickerSocket(t)
	expired := tickerRoom(t, reg, slow)
	expired.Updated = time.Now().Add(-31 * time.Minute)
	healthy := tickerRoom(t, reg, other)
	gate.blocked.Store(true)

	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	closed := make(chan error, 1)
	go func() {
		_, _, err := peer.Read(ctx)
		closed <- err
	}()
	assertTickNotBlocked(t, reg, healthy, release)
	if reg.Get(expired.Code) != nil {
		t.Fatal("expired room remained discoverable")
	}
	release()
	if err := <-closed; websocket.CloseStatus(err) != websocket.StatusNormalClosure {
		t.Fatalf("expected graceful expiry close, got %v", err)
	}
}
