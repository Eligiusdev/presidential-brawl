package sim

import "testing"

func TestEastAsiaFighterParity(t *testing.T) {
	for _, fixture := range []struct {
		fighter, rival, ultimate, primitive string
	}{
		{"xijinping", "kimjongun", "ult_xijinping", "spawnProjectile"},
		{"kimjongun", "xijinping", "ult_kimjongun", "dashStrike"},
	} {
		t.Run(fixture.fighter, func(t *testing.T) {
			m, err := NewOnlineMatch([]string{fixture.fighter, fixture.rival}, 0, 53017)
			if err != nil {
				t.Fatal(err)
			}
			fighter, rival := m.Fighters[0], m.Fighters[1]
			fighter.X, rival.X = 620, 677
			fighter.Y, rival.Y = m.Main.Y-fighter.H, m.Main.Y-rival.H
			fighter.On, rival.On = true, true

			m.fireUlt(&Telegraph{F: 0, O: 1})
			if len(m.UltEffects) != 1 || m.UltEffects[0].Kind != fixture.ultimate ||
				m.UltEffects[0].Spec.Primitive != fixture.primitive {
				t.Fatalf("expected %s to activate %s", fixture.fighter, fixture.ultimate)
			}
			wire, err := m.MarshalCheckpoint()
			if err != nil {
				t.Fatal(err)
			}
			checkpoint, err := DecodeCheckpoint(wire)
			if err != nil {
				t.Fatal(err)
			}
			replay := func() string {
				for range 100 {
					m.Step(nil)
				}
				return hashMatch(t, m)
			}
			want := replay()
			if m.Fighters[1].Pct <= 0 {
				t.Fatal("ultimate missed the stationary rival in range")
			}
			if !m.Restore(checkpoint) || replay() != want {
				t.Fatal("ultimate diverged after restoring the checkpoint")
			}
			t.Logf("east-asia-hash-%s=%s", fixture.fighter, want)
		})
	}
}
