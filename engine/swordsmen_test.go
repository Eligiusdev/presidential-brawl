package sim

import "testing"

func TestRosterUltimateRollback(t *testing.T) {
	fixtures := []struct {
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
		{"petro", "spawnZone", "beam", "launch"},
		{"santos", "spawnZone", "ring", "clear"},
		{"batlle", "spawnZone", "beam", "slow"},
		{"cardenas", "spawnProjectile", "beam", ""},
		{"nkrumah", "spawnZone", "orb", "pull"},
		{"mandela", "arenaEffect", "ring", "heal"},
		{"kalam", "spawnProjectile", "beam", ""},
		{"uribe", "spawnEntity", "slash", ""},
		{"bukele", "arenaEffect", "block", ""},
		{"sheinbaum", "spawnProjectile", "beam", "clear"},
		{"noboa", "spawnProjectile", "ground", ""},
		{"duque", "spawnProjectile", "slash", "launch"},
		{"lincoln", "spawnZone", "ground", "launch"},
		{"trump", "arenaEffect", "block", ""},
		{"eisenhower", "spawnProjectile", "orb", ""},
		{"fdr", "spawnProjectile", "block", "clear"},
		{"kennedy", "arenaEffect", "ring", "gravity"},
		{"teddy", "spawnZone", "beam", "launch"},
		{"juarez", "spawnZone", "ring", "slow"},
		{"degaulle", "spawnProjectile", "beam", ""},
		{"chirac", "arenaEffect", "block", "launch"},
		{"macron", "counterStance", "ring", "clear"},
		{"mitterrand", "arenaEffect", "beam", ""},
		{"allende", "arenaEffect", "ground", ""},
		{"lula", "spawnZone", "block", "launch"},
		{"vargas", "spawnZone", "ground", ""},
		{"kubitschek", "arenaEffect", "orb", ""},
		{"mujica", "arenaEffect", "ground", "late"},
		{"kast", "spawnEntity", "block", "reflect"},
		{"milei", "dashStrike", "slash", "speed"},
		{"nyerere", "spawnZone", "ring", ""},
		{"robinson", "arenaEffect", "beam", "pull"},
		{"sankara", "spawnZone", "beam", "launch"},
		{"sunyatsen", "spawnProjectile", "orb", "slow"},
		{"ataturk", "spawnProjectile", "ground", "clear"},
		{"pertini", "arenaEffect", "block", "late"},
		{"obama", "spawnProjectile", "ring", "slow"},
		{"biden", "spawnEntity", "block", "launch"},
		{"havel", "arenaEffect", "block", ""},
		{"masaryk", "spawnZone", "beam", "pull"},
		{"walesa", "arenaEffect", "block", "late"},
		{"kekkonen", "dashStrike", "slash", "late"},
		{"aquiles", "dashStrike", "slash", "launch"},
		{"juana", "arenaEffect", "beam", "launch"},
		{"policarpa", "spawnZone", "slash", "pull"},
		{"napoleon", "spawnEntity", "slash", ""},
		{"antoinette", "spawnZone", "orb", "clear"},
		{"bathory", "arenaEffect", "ring", "late"},
		{"maduro", "spawnZone", "ground", ""},
		{"putin", "spawnEntity", "block", "reflect"},
		{"xiomara", "spawnZone", "beam", "launch"},
		{"diazcanel", "spawnProjectile", "ground", "clear"},
		{"ortega", "arenaEffect", "block", "late"},
		{"simo", "spawnProjectile", "beam", ""},
		{"sarmiento", "spawnZone", "orb", "launch"},
		{"alfaro", "spawnEntity", "block", ""},
		{"espartaco", "spawnEntity", "ground", "reflect"},
		{"ricaurte", "spawnZone", "ring", ""},
		{"abelardo", "dashStrike", "slash", "launch"},
		{"xijinping", "spawnProjectile", "ground", "clear"},
		{"kimjongun", "dashStrike", "slash", "late"},
	}
	covered := make(map[string]bool, len(fixtures))
	for _, fixture := range fixtures {
		if covered[fixture.id] || Data().Presidents[fixture.id] == nil {
			t.Fatalf("invalid or duplicate fixture: %s", fixture.id)
		}
		covered[fixture.id] = true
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
			t.Logf("roster-ultimate-hash-%s=%s", fixture.id, hash)
		})
	}
	for id := range Data().Presidents {
		if !covered[id] {
			t.Errorf("missing ultimate fixture for %s", id)
		}
	}
}

func TestPetroFinisherLaunchesVertically(t *testing.T) {
	m, err := NewOnlineMatch([]string{"petro", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	m.fireUlt(&Telegraph{F: 0, O: 1})
	ultimate := m.UltEffects[0]
	rival := m.Fighters[1]
	m.contactUltimate(ultimate, m.Fighters[0], rival, ultimate.Spec.Hits-1, 1)
	if rival.VY >= 0 || rival.VX < -0.001 || rival.VX > 0.001 {
		t.Fatalf("expected a vertical launch, got vx=%f vy=%f", rival.VX, rival.VY)
	}
}

func TestBukeleDetonationWaitsAtMarkedPoint(t *testing.T) {
	m, err := NewOnlineMatch([]string{"bukele", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	m.fireUlt(&Telegraph{F: 0, O: 1})
	u := m.UltEffects[0]
	f, rival := m.Fighters[0], m.Fighters[1]
	m.advanceSpecialized(u, f, rival)
	if u.Specialized.Active || rival.Pct != 0 {
		t.Fatal("detonation struck before the delay")
	}
	u.T = u.Dur / 2
	m.advanceSpecialized(u, f, rival)
	if !u.Specialized.Active || rival.Pct <= 0 || u.Specialized.Point.X != u.Specialized.Origin.X || u.Specialized.Point.Y != u.Specialized.Origin.Y {
		t.Fatal("detonation failed to strike after the delay at the marked point")
	}
}

func TestKennedyGravityEndsWithUltimate(t *testing.T) {
	m, err := NewOnlineMatch([]string{"kennedy", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	m.fireUlt(&Telegraph{F: 0, O: 1})
	m.Step(nil)
	if m.GravityFactor != .5 {
		t.Fatal("expected lunar gravity during the descent")
	}
	m.UltEffects[0].T = m.UltEffects[0].Dur
	m.Step(nil)
	if m.GravityFactor != 1 {
		t.Fatal("expected normal gravity after the descent")
	}
}

func TestMacronShieldMovesAndDoesNotRefreshOnContact(t *testing.T) {
	m, err := NewOnlineMatch([]string{"macron", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	f, rival := m.Fighters[0], m.Fighters[1]
	f.X, rival.X = 620, 950
	m.fireUlt(&Telegraph{F: 0, O: 1})
	u := m.UltEffects[0]
	f.X += 50
	u.T = 20
	m.advanceSpecialized(u, f, rival)
	if u.Specialized.Point.X != f.CX() {
		t.Fatal("shield did not follow Macron")
	}
	m.addProjectile(&Projectile{X: f.CX(), Y: f.CY(), W: 12, H: 12, Owner: 1, Life: 30})
	m.updateProjectiles()
	if len(m.Projectiles) != 0 || u.T != 20 {
		t.Fatal("shield must destroy the projectile without resetting its duration")
	}
}

func TestKastReflectsWithoutRestartingUltimate(t *testing.T) {
	m, err := NewOnlineMatch([]string{"kast", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	m.fireUlt(&Telegraph{F: 0, O: 1})
	u := m.UltEffects[0]
	u.T = 20
	m.advanceSpecialized(u, m.Fighters[0], m.Fighters[1])
	p := &Projectile{X: u.Specialized.Point.X, Y: u.Specialized.Point.Y, W: 12, H: 12, VX: -2, Dir: -1, Owner: 1, Life: 30}
	m.addProjectile(p)
	m.updateProjectiles()
	if len(m.Projectiles) != 1 || p.Owner != 0 || p.VX != 2 || u.T != 20 {
		t.Fatal("expected reflected projectile and unchanged ultimate timer")
	}
}

func TestNyerereRingsActuallyActivate(t *testing.T) {
	m, err := NewOnlineMatch([]string{"nyerere", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	m.fireUlt(&Telegraph{F: 0, O: 1})
	u := m.UltEffects[0]
	u.T = u.Dur / 5
	m.advanceSpecialized(u, m.Fighters[0], m.Fighters[1])
	if !u.Specialized.Triggered || !u.Specialized.Active {
		t.Fatal("rings must become active without an incoming attack")
	}
}

func TestKekkonenDashDoesNotHitBeforeDescent(t *testing.T) {
	m, err := NewOnlineMatch([]string{"kekkonen", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	f, rival := m.Fighters[0], m.Fighters[1]
	m.fireUlt(&Telegraph{F: 0, O: 1})
	u := m.UltEffects[0]
	u.T = u.Dur / 2
	m.advanceSpecialized(u, f, rival)
	if u.Specialized.Active {
		t.Fatal("jump must not be active during its ascent")
	}
	u.T = u.Dur * 4 / 5
	m.advanceSpecialized(u, f, rival)
	if !u.Specialized.Active {
		t.Fatal("jump must become active during its descent")
	}
}

func TestNapoleonEagleMovesIndependently(t *testing.T) {
	m, err := NewOnlineMatch([]string{"napoleon", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	f, rival := m.Fighters[0], m.Fighters[1]
	x, y := f.X, f.Y
	m.fireUlt(&Telegraph{F: 0, O: 1})
	u := m.UltEffects[0]
	start := u.Specialized.Point
	u.T = u.Dur * 3 / 4
	m.advanceSpecialized(u, f, rival)
	if f.X != x || f.Y != y || u.Specialized.Point.X <= start.X {
		t.Fatal("eagle must travel forward independently of Napoleon")
	}
}

func TestPutinReflectorStaysAtCastPoint(t *testing.T) {
	m, err := NewOnlineMatch([]string{"putin", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	f, rival := m.Fighters[0], m.Fighters[1]
	m.fireUlt(&Telegraph{F: 0, O: 1})
	u := m.UltEffects[0]
	point := u.Specialized.Point
	f.X -= 65
	u.T = 10
	m.advanceSpecialized(u, f, rival)
	if !u.Specialized.Active || u.Specialized.Point != point {
		t.Fatal("ice shield must stay active at its starting position")
	}
	p := &Projectile{X: point.X, Y: point.Y, W: 12, H: 12, VX: -2, Dir: -1, Owner: 1, Life: 30}
	m.addProjectile(p)
	m.updateProjectiles()
	if p.Owner != 0 || p.VX != 2 || u.T != 10 {
		t.Fatal("ice shield must reflect without restarting")
	}
}
