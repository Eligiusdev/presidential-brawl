package ws

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/presidential-brawl/server/contract"
	rooms "github.com/presidential-brawl/server/internal/room"
)

func TestResumeReplacesUnreadSocketBeforeCloseHandshake(t *testing.T) {
	reg := rooms.NewRegistry()
	srv := &Server{Reg: reg}
	server := httptest.NewServer(http.HandlerFunc(srv.ServeWS))
	defer server.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	connect := func() *websocket.Conn {
		t.Helper()
		c, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = c.CloseNow() })
		return c
	}
	send := func(c *websocket.Conn, msg contract.ClientMessage) {
		t.Helper()
		data, err := json.Marshal(msg)
		if err != nil {
			t.Fatal(err)
		}
		if err := c.Write(ctx, websocket.MessageText, data); err != nil {
			t.Fatal(err)
		}
	}
	seat := func(readCtx context.Context, c *websocket.Conn) contract.SeatMessage {
		t.Helper()
		for {
			_, data, err := c.Read(readCtx)
			if err != nil {
				t.Fatalf("waiting for seat: %v", err)
			}
			var msg contract.SeatMessage
			if err := json.Unmarshal(data, &msg); err == nil && msg.Type == "seat" {
				return msg
			}
		}
	}

	old := connect()
	send(old, contract.ClientMessage{Protocol: contract.Protocol, Type: contract.CCreate, MaxPlayers: 2})
	initial := seat(ctx, old)
	room := reg.Get(initial.Code)
	room.Mu().Lock()
	player := room.Players[initial.Slot]
	previous := player.WS
	player.Seq = 17
	player.RollbackStreamWS = previous
	player.RollbackSyncAt = time.Now()
	player.RollbackCheckpointAt = player.RollbackSyncAt
	room.Mu().Unlock()

	// The old mobile transport can still be reachable by the server even
	// though the client isn't reading it anymore. Never read the old
	// transport until its replacement learns its seat.
	newConn := connect()
	send(newConn, contract.ClientMessage{Protocol: contract.Protocol, Type: contract.CResume, Code: initial.Code, Token: initial.Token})
	resumeCtx, finishResume := context.WithTimeout(ctx, 2*time.Second)
	resumed := seat(resumeCtx, newConn)
	finishResume()
	if resumed.Code != initial.Code || resumed.Token != initial.Token || resumed.Slot != initial.Slot || resumed.Seq != 17 {
		t.Fatalf("reconnect lost seat or input sequence: %+v", resumed)
	}

	for {
		_, _, err := old.Read(ctx)
		if err == nil {
			continue // buffered room message
		}
		if code := websocket.CloseStatus(err); code != 4001 {
			t.Fatalf("old socket did not get the replacement close code: %v", err)
		}
		break
	}
	for slices.Contains(reg.AllClients(), previous) {
		select {
		case <-time.After(time.Millisecond):
		case <-ctx.Done():
			t.Fatal("old transport was not cleaned up")
		}
	}

	room.Mu().Lock()
	stillBound := room.Players[initial.Slot] == player && player.WS != previous && player.WS != nil && player.LeftAt.IsZero()
	resetSync := player.RollbackStreamWS == nil && player.RollbackSyncAt.IsZero() && player.RollbackCheckpointAt.IsZero()
	room.Mu().Unlock()
	if !stillBound || !resetSync {
		t.Fatalf("replacement lost room binding or inherited transport state: bound=%t resetSync=%t", stillBound, resetSync)
	}
}
