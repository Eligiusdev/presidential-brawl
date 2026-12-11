package sim

import (
	"crypto/sha256"
	"fmt"
	"math"
	"testing"
)

func contactFixture(t testing.TB, players int, individual bool) *Match {
	t.Helper()
	m := rollbackMatch(t, players)
	spec := &MoveData{
		Dur: 60, Individual: individual,
		Ph: []PhaseData{{A: []int{1, 30}, HB: &BoxDef{FX: 0, Y: -80, W: 80, H: 100}, Dmg: 8}},
	}
	for i, f := range m.Fighters {
		f.X, f.Y, f.Face, f.Inv, f.Dead = 100+float64(i)*150, 340, 1, 0, 0
		f.Atk = &ActiveAtk{Spec: spec, T: 1, Hits: map[string]bool{}}
	}
	return m
}

func TestContactLocalityKeepsEdgesAndSlotOrder(t *testing.T) {
	for _, individual := range []bool{false, true} {
		t.Run(fmt.Sprintf("individual=%t", individual), func(t *testing.T) {
			m := contactFixture(t, 8, individual)
			attacker := m.Fighters[0]
			for _, f := range m.Fighters[1:] {
				f.Atk = nil
			}
			box := attacker.hitRect(*attacker.Atk.Spec.Ph[0].HB)
			if individual {
				box.W *= .75 + .25*math.Sin(math.Pi/30)
			}
			first, second, edge := m.Fighters[1], m.Fighters[2], m.Fighters[3]
			first.X, second.X, edge.X = box.X+1, box.X+2, box.X+box.W
			step := func() {
				if individual {
					m.resolveIndividualStrikes()
				} else {
					m.advanceAttack(attacker)
				}
			}
			step()
			if first.Pct != 8 || second.Pct <= first.Pct || edge.Pct != 0 || len(attacker.Atk.Hits) != 2 {
				t.Fatalf("wrong contact or order: %.2f %.2f %.2f hits=%v", first.Pct, second.Pct, edge.Pct, attacker.Atk.Hits)
			}
			firstDamage, secondDamage := first.Pct, second.Pct
			step()
			if first.Pct != firstDamage || second.Pct != secondDamage {
				t.Fatal("the same phase hit a target twice")
			}
		})
	}
}

// These digests were recorded on the unmodified base and cover every simulation frame.
func TestContactLocalityReplay(t *testing.T) {
	for _, tc := range []struct {
		players int
		want    string
	}{
		{2, "b966bebd062a50d4c47d3a77f17b00dd2cba06569f10978566eaae3730439642"},
		{8, "920e433a53d39effa7ca88a4e0c357c895cf15e04eb6b08accea313ada0180a7"},
	} {
		n := tc.players
		t.Run(fmt.Sprint(n), func(t *testing.T) {
			m := rollbackMatch(t, n)
			h := sha256.New()
			for frame := 1; frame <= 480; frame++ {
				m.Step(testInputs(frame, n))
				_, _ = h.Write([]byte(hashMatch(t, m)))
			}
			if got := fmt.Sprintf("%x", h.Sum(nil)); got != tc.want {
				t.Fatalf("combat replay changed: got %s want %s", got, tc.want)
			}
		})
	}
}

func BenchmarkContactLocalitySeparated(b *testing.B) {
	for _, n := range []int{2, 8} {
		for _, individual := range []bool{false, true} {
			b.Run(fmt.Sprintf("%d/individual=%t", n, individual), func(b *testing.B) {
				m := contactFixture(b, n, individual)
				b.ReportAllocs()
				for b.Loop() {
					if individual {
						m.resolveIndividualStrikes()
					} else {
						m.Strikes = m.Strikes[:0]
						for _, f := range m.Fighters {
							f.Atk.T = 1
							m.advanceAttack(f)
						}
					}
				}
			})
		}
	}
}
