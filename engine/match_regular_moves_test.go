package sim

import "testing"

func TestRegularMoveBookActivatesEveryCommand(t *testing.T) {
	if Data().MoveBookVersion != 1 || len(FighterIDs()) != 73 {
		t.Fatal("expected the first authored book for 73 fighters")
	}
	for _, id := range FighterIDs() {
		t.Run(id, func(t *testing.T) {
			for _, f := range []struct {
				slot  string
				input []string
			}{
				{"jab", []string{"light"}}, {"neutral", []string{"heavy"}},
				{"up", []string{"heavy", "jump"}}, {"down", []string{"heavy", "down"}},
			} {
				m, err := NewOnlineMatch([]string{id, "robinson"}, 0, 71)
				if err != nil {
					t.Fatal(err)
				}
				attacker := m.Fighters[0]
				want := attacker.Move(f.slot)
				if want == nil || want.Name == "" || want.Frames == nil {
					t.Fatalf("%s: missing authored move", f.slot)
				}
				m.Step([][]string{f.input, nil})
				if attacker.Atk == nil || attacker.Atk.Spec.Name != want.Name {
					t.Fatalf("%s: input did not activate %s", f.slot, want.Name)
				}
				for range want.Dur + 1 {
					m.Step(nil)
				}
			}
		})
	}
}
