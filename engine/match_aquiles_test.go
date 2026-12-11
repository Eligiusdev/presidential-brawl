package sim

import "testing"

func TestAquilesWallRecoveryDeterminism(t *testing.T) {
	for _, tc := range []struct {
		name, direction string
		wall            int
		wantFace        int
		wantKick        bool
	}{
		{"left contact", "right", 1, -1, true},
		{"right contact", "left", -1, 1, true},
		{"left contact without commitment", "", 1, 1, false},
		{"open air steered", "left", 0, -1, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			m, err := NewOnlineMatch([]string{"aquiles", "robinson"}, 0, 27)
			if err != nil {
				t.Fatal(err)
			}
			f := m.Fighters[0]
			f.On, f.Wall, f.Face, f.AirJ, f.FastFall = false, tc.wall, 1, 0, true
			f.X, f.Y = m.Main.X-f.W-48, m.Main.Y+10
			if tc.wall == 1 {
				f.X = m.Main.X - f.W
			}
			if tc.wall == -1 {
				f.X = m.Main.X + m.Main.W
			}
			beginY := f.Y
			keys := []string{"heavy", "jump"}
			if tc.direction != "" {
				keys = append(keys, tc.direction)
			}
			replay := func() string {
				m.Step([][]string{keys, nil})
				if f.Atk == nil || f.Atk.Spec.Name != "Salto del Pélida" || !f.UpSpecUsed || f.FastFall || f.AirJ != 0 {
					t.Fatalf("invalid recovery state: attack=%v used=%t fastFall=%t airJ=%d", f.Atk, f.UpSpecUsed, f.FastFall, f.AirJ)
				}
				if f.Y >= beginY || f.Face != tc.wantFace || f.Inv != 0 || (f.VY < -22) != tc.wantKick {
					t.Fatalf("unexpected launch: y=%f vy=%f face=%d inv=%d", f.Y, f.VY, f.Face, f.Inv)
				}
				if tc.wantKick && f.VX*float64(tc.wantFace) <= 0 {
					t.Fatal("rebound must go away from the wall")
				}
				f.Atk = nil
				m.Step(nil)
				m.Step([][]string{keys, nil})
				if f.Atk != nil || !f.UpSpecUsed {
					t.Fatal("recovery refreshed without landing")
				}
				return hashMatch(t, m)
			}
			cp := m.Save()
			want := replay()
			if !m.Restore(cp) {
				t.Fatal("restore failed")
			}
			f = m.Fighters[0]
			if got := replay(); got != want {
				t.Fatalf("aq-%s state after rollback: %s != %s", tc.name, got, want)
			}
			t.Logf("aquiles-%s=%s", tc.name, want)
		})
	}
}

func TestAquilesAnilloKeepsFury(t *testing.T) {
	m, err := NewOnlineMatch([]string{"aquiles", "robinson"}, 0, 27)
	if err != nil {
		t.Fatal(err)
	}
	f := m.Fighters[0]
	m.Step([][]string{{"heavy", "down"}, nil})
	if f.Atk == nil || f.Atk.Spec.Name != "Anillo de bronce tesalio" || f.Rage != 300 {
		t.Fatal("Anillo must still activate Tesalia fury")
	}
}

func TestAquilesCanReturnAfterWallKick(t *testing.T) {
	for _, wall := range []int{1, -1} {
		m, err := NewOnlineMatch([]string{"aquiles", "robinson"}, 0, 27)
		if err != nil {
			t.Fatal(err)
		}
		f := m.Fighters[0]
		f.On, f.Wall, f.Face, f.AirJ = false, wall, wall, 0
		f.X, f.Y = m.Main.X-f.W, m.Main.Y+10
		dir := "right"
		if wall < 0 {
			f.X, dir = m.Main.X+m.Main.W, "left"
		}
		m.Step([][]string{{"heavy", "jump", dir}, nil})
		released, landed := false, false
		for range 110 {
			keys := []string{dir}
			if landed {
				keys = nil
			}
			m.Step([][]string{keys, nil})
			if f.Atk == nil {
				released = true
			}
			if released && f.On {
				landed = true
				break
			}
		}
		if !landed || f.Dead != 0 || f.UpSpecUsed || f.AirJ != 2 {
			t.Fatalf("failed to return from side %d: x=%f y=%f on=%t used=%t airJ=%d", wall, f.X, f.Y, f.On, f.UpSpecUsed, f.AirJ)
		}
	}
}
