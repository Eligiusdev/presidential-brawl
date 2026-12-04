package rooms

import (
	"bytes"
	"encoding/json"
	"fmt"
	"testing"

	sim "github.com/presidential-brawl/engine"
)

// Reference encoding before memoization; used for byte parity and A/B.
func encodeStreamReference(r *Room) ([]byte, error) {
	reply := r.rollbackReplyLocked()
	reply.Stream = true
	for f := max(1, r.Match.Frame-streamedHistorySize+1); f <= r.Match.Frame; f++ {
		entry := r.rollback.frames[f%confirmedHistorySize]
		if entry.Frame != f {
			reply.Inputs = reply.Inputs[:0]
			continue
		}
		reply.Inputs = append(reply.Inputs, entry)
	}
	if len(reply.Inputs) == 0 {
		return nil, nil
	}
	return json.Marshal(reply)
}

func TestMemoizedRollbackStreamWireParity(t *testing.T) {
	r := &Room{Match: &sim.Match{}, MatchSlots: []int{0, 3}}
	r.syncHistory()
	var queued, frozen []byte
	assertParity := func() []byte {
		t.Helper()
		got, err := r.EncodeRollbackStreamLocked()
		want, refErr := encodeStreamReference(r)
		if err != nil || refErr != nil || !bytes.Equal(got, want) {
			t.Fatalf("frame %d: encoding changed (errors: %v / %v)\ngot  %s\nwant %s", r.Match.Frame, err, refErr, got, want)
		}
		return got
	}
	if packet := assertParity(); packet != nil {
		t.Fatal("no inputs should not emit a packet")
	}
	for f := 1; f <= 3*confirmedHistorySize; f++ {
		r.Match.Frame = f
		// Exercise a hole, nil vs empty slices, non-contiguous seats,
		// escaping, and replacement of ring entries across wraps.
		if f != 8 && f != 17 {
			in := []string{"left", "<\u2028>\""}
			r.RecordConfirmedLocked([][]string{in, {}}, []int{f * 2, -1})
			in[0] = "mutated after recording"
		}
		got := assertParity()
		if f == 6 {
			queued, frozen = got, bytes.Clone(got)
		}
	}
	if !bytes.Equal(queued, frozen) {
		t.Fatal("later packets mutated bytes retained by a socket")
	}
	old := r.rollback.id
	r.Match = &sim.Match{Frame: 1}
	r.syncHistory()
	if r.rollback.id != old+1 || assertParity() != nil {
		t.Fatal("new match carried over cached inputs")
	}
	r.RecordConfirmedLocked([][]string{{"jump"}, nil}, []int{1, -1})
	assertParity()
	r.ClearRollbackLocked()
	if assertParity() != nil {
		t.Fatal("clearing rollback retained cached inputs")
	}
}

func BenchmarkRollbackStream(b *testing.B) {
	for _, players := range []int{2, 8} {
		for _, variant := range []struct {
			name   string
			encode func(*Room) ([]byte, error)
		}{{"baseline", encodeStreamReference}, {"memoized", (*Room).EncodeRollbackStreamLocked}} {
			b.Run(fmt.Sprintf("players=%d/%s", players, variant.name), func(b *testing.B) {
				room := &Room{Match: &sim.Match{}, MatchSlots: make([]int, players)}
				room.syncHistory()
				held := make([][]string, players)
				seq := make([]int, players)
				for i := range held {
					room.MatchSlots[i] = i
					held[i] = []string{"right", "light"}
				}
				record := func() {
					room.Match.Frame++
					for i := range seq {
						seq[i] = room.Match.Frame + i
					}
					room.RecordConfirmedLocked(held, seq)
				}
				for range streamedHistorySize {
					record()
				}
				b.ReportAllocs()
				for b.Loop() {
					// The ticker records two new frames per stream packet.
					record()
					record()
					packet, err := variant.encode(room)
					if err != nil || len(packet) == 0 {
						b.Fatal("empty or invalid packet", err)
					}
				}
			})
		}
	}
}
