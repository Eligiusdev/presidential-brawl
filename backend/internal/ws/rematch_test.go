package ws

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	sim "github.com/presidential-brawl/engine"
	"github.com/presidential-brawl/server/contract"
	rooms "github.com/presidential-brawl/server/internal/room"
)

func TestDuelPostMatchRequiresMatchingCurrentVotes(t *testing.T) {
	reg := rooms.NewRegistry()
	srv := &Server{Reg: reg, FighterIDs: map[string]bool{"bolivar": true, "sucre": true},
		CreateMatch: func(ids []string, stage, stocks int, onEnd func([]int)) *sim.Match {
			cfg := sim.DefaultConfig()
			cfg.Stocks = stocks
			match, err := sim.NewOnlineMatchWithConfig(ids, stage, 42, cfg)
			if err != nil {
				t.Errorf("create match: %v", err)
				return nil
			}
			match.OnEnd = onEnd
			return match
		},
	}
	server := httptest.NewServer(http.HandlerFunc(srv.ServeWS))
	defer server.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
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
	send := func(c *websocket.Conn, m contract.ClientMessage) {
		t.Helper()
		data, err := json.Marshal(m)
		if err != nil {
			t.Fatal(err)
		}
		if err := c.Write(ctx, websocket.MessageText, data); err != nil {
			t.Fatal(err)
		}
	}
	read := func(c *websocket.Conn, predicate func([]byte) bool) {
		t.Helper()
		for {
			_, data, err := c.Read(ctx)
			if err != nil {
				t.Fatal(err)
			}
			if predicate(data) {
				return
			}
		}
	}
	seat := func(c *websocket.Conn) contract.SeatMessage {
		t.Helper()
		var result contract.SeatMessage
		read(c, func(data []byte) bool { _ = json.Unmarshal(data, &result); return result.Type == "seat" })
		return result
	}
	state := func(c *websocket.Conn, test func(contract.RoomState) bool) contract.RoomState {
		t.Helper()
		var result contract.RoomState
		read(c, func(data []byte) bool {
			result = contract.RoomState{}
			_ = json.Unmarshal(data, &result)
			return result.Type == "room" && test(result)
		})
		return result
	}
	barrier := func(c *websocket.Conn) {
		t.Helper()
		send(c, contract.ClientMessage{Type: contract.CPing})
		read(c, func(data []byte) bool { return string(data) == `{"type":"pong"}` })
	}
	host := connect()
	private := false
	send(host, contract.ClientMessage{Type: contract.CCreate, Protocol: contract.Protocol, MaxPlayers: 2, Public: &private})
	hostSeat := seat(host)
	guest := connect()
	send(guest, contract.ClientMessage{Type: contract.CJoin, Protocol: contract.Protocol, Code: hostSeat.Code})
	guestSeat := seat(guest)
	room := reg.Get(hostSeat.Code)
	ready := true
	send(host, contract.ClientMessage{Type: contract.CSelect, FighterID: "bolivar"})
	send(host, contract.ClientMessage{Type: contract.CReady, Ready: &ready})
	send(guest, contract.ClientMessage{Type: contract.CSelect, FighterID: "sucre"})
	send(guest, contract.ClientMessage{Type: contract.CReady, Ready: &ready})
	state(host, func(s contract.RoomState) bool {
		return s.Players[0] != nil && s.Players[1] != nil && s.Players[0].Ready && s.Players[1].Ready
	})
	send(host, contract.ClientMessage{Type: contract.CStart})
	first := state(host, func(s contract.RoomState) bool { return s.Playing })
	end := func() {
		room.Mu().Lock()
		room.Match.OnEnd([]int{0, 1})
		room.Mu().Unlock()
		srv.publish(room)
	}
	vote := func(c *websocket.Conn, choice string, round int) {
		send(c, contract.ClientMessage{Type: contract.CPostMatch, Choice: choice, RoundID: round})
	}
	end()
	// Old clients cannot bypass the required agreement.
	send(host, contract.ClientMessage{Type: contract.CLobby})
	barrier(host)
	vote(host, "rematch", first.RoundID)
	waiting := state(guest, func(s contract.RoomState) bool { return len(s.PostMatchVotes) == 2 && s.PostMatchVotes[0] == "rematch" })
	if waiting.Standings == nil || waiting.RoundID != first.RoundID {
		t.Fatalf("single vote changed round: %+v", waiting)
	}
	vote(guest, "reselect", first.RoundID)
	mismatch := state(host, func(s contract.RoomState) bool {
		return len(s.PostMatchVotes) == 2 && s.PostMatchVotes[1] == "reselect"
	})
	if mismatch.Standings == nil || mismatch.RoundID != first.RoundID || mismatch.Revision <= waiting.Revision {
		t.Fatalf("mismatch unexpectedly advanced: %+v", mismatch)
	}
	vote(guest, "", first.RoundID)
	state(host, func(s contract.RoomState) bool {
		return s.Revision > mismatch.Revision && len(s.PostMatchVotes) == 2 && s.PostMatchVotes[1] == ""
	})
	vote(guest, "rematch", first.RoundID)
	second := state(host, func(s contract.RoomState) bool { return s.RoundID > first.RoundID && s.Playing && s.Standings == nil })
	if second.Code != first.Code || *second.Players[0].FighterID != "bolivar" || *second.Players[1].FighterID != "sucre" || second.Stage != first.Stage || second.Stocks != first.Stocks {
		t.Fatalf("rematch did not preserve room setup: %+v", second)
	}
	end()
	vote(host, "reselect", first.RoundID) // stale vote from old round
	barrier(host)
	vote(guest, "reselect", second.RoundID)
	state(host, func(s contract.RoomState) bool {
		return len(s.PostMatchVotes) == 2 && s.PostMatchVotes[0] == "" && s.PostMatchVotes[1] == "reselect"
	})
	_ = guest.CloseNow()
	state(host, func(s contract.RoomState) bool {
		return s.Players[1] != nil && !s.Players[1].Connected && len(s.PostMatchVotes) == 2 && s.PostMatchVotes[0] == "" && s.PostMatchVotes[1] == ""
	})
	vote(host, "reselect", second.RoundID) // unavailable while rival is disconnected
	barrier(host)
	guest = connect()
	send(guest, contract.ClientMessage{Type: contract.CResume, Protocol: contract.Protocol, Code: guestSeat.Code, Token: guestSeat.Token})
	if resumed := seat(guest); resumed.Slot != guestSeat.Slot {
		t.Fatalf("lost session seat: %+v", resumed)
	}
	state(host, func(s contract.RoomState) bool {
		return s.Players[1] != nil && s.Players[1].Connected && s.Standings != nil
	})
	vote(guest, "reselect", second.RoundID)
	state(host, func(s contract.RoomState) bool {
		return len(s.PostMatchVotes) == 2 && s.PostMatchVotes[0] == "" && s.PostMatchVotes[1] == "reselect"
	})
	vote(host, "reselect", second.RoundID)
	for _, c := range []*websocket.Conn{host, guest} {
		lobby := state(c, func(s contract.RoomState) bool { return s.RoundID == second.RoundID && !s.Playing })
		if lobby.Code != first.Code || lobby.Standings != nil || lobby.Players[0].FighterID != nil || lobby.Players[1].FighterID != nil || lobby.Players[0].Ready || lobby.Players[1].Ready {
			t.Fatalf("reselection did not clear fighters and readiness: %+v", lobby)
		}
	}
}
