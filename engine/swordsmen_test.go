package sim

import "testing"

func TestSwordsmenUltimateRollback(t *testing.T) {
	for _, fixture := range []struct {
		id, primitive, shape, flag string
	}{
		{"bolivar", "dashStrike", "slash", ""},
		{"sanmartin", "arenaEffect", "slash", "clear"},
		{"sucre", "spawnZone", "ring", "pull"},
		{"ohiggins", "dashStrike", "beam", ""},
		{"elcid", "spawnProjectile", "ground", ""},
		{"wallace", "spawnZone", "ground", "slow"},
		{"washington", "spawnEntity", "ground", "clear"},
		{"artigas", "spawnZone", "ring", "pull"},
		{"alejandro", "arenaEffect", "beam", ""},
		{"cesar", "spawnProjectile", "slash", ""},
		{"musashi", "dashStrike", "slash", "speed"},
		{"gengis", "spawnEntity", "slash", ""},
	} {
		t.Run(fixture.id, func(t *testing.T) {
			m, err := NewOnlineMatch([]string{fixture.id, "robinson"}, 0, 53017)
			if err != nil {
				t.Fatal(err)
			}
			f, o := m.Fighters[0], m.Fighters[1]
			f.X, o.X = 620, 680
			f.Y, o.Y = m.Main.Y-f.H, m.Main.Y-o.H
			f.On, o.On = true, true
			m.fireUlt(&Telegraph{F: 0, O: 1})
			if len(m.UltEffects) != 1 {
				t.Fatal("ultimate did not start")
			}
			u := m.UltEffects[0]
			if u.Spec.ID != "ult_"+fixture.id || u.Spec.Primitive != fixture.primitive ||
				u.Specialized.Ultimate.Profile.Shape != fixture.shape ||
				(fixture.flag != "" && !hasFlag(u, fixture.flag)) {
				t.Fatal("incorrect ultimate profile")
			}
			before := m.Save()
			replay := func() string {
				for range 90 {
					m.Step(nil)
				}
				return hashMatch(t, m)
			}
			hash := replay()
			if !m.Restore(before) || replay() != hash {
				t.Fatal("ultimate diverged after restoring state")
			}
			t.Logf("swordsmen-hash-%s=%s", fixture.id, hash)
		})
	}
}
