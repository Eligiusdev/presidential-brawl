package sim

import "testing"

func TestIdleHumanIsNeverReplacedByCPU(t *testing.T) {
	for _, mode := range []string{"versus", "campaign", "training"} {
		t.Run(mode, func(t *testing.T) {
			m, err := NewLocalMatch([]string{"bolivar", "aquiles"}, 0, 91, DefaultConfig(), mode)
			if err != nil {
				t.Fatal(err)
			}
			for range 90 {
				m.Step(nil)
			}
			if f := m.Fighters[0]; f.AIRNG != 0 || f.Cur != (Input{}) {
				t.Fatalf("idle human got generated inputs: %+v", f.Cur)
			}
			if mode == "training" && m.Fighters[1].AIRNG != 0 {
				t.Fatal("training dummy must not act as a CPU rival")
			}
			if mode == "campaign" && m.Fighters[1].AIRNG == 0 {
				t.Fatal("campaign rival must still run CPU with idle human inputs")
			}
		})
	}
}

func TestCPUChangesElevationAndRespectsAttackRecovery(t *testing.T) {
	m := rollbackMatch(t, 2)
	f, opponent := m.Fighters[1], m.Fighters[0]
	f.X, opponent.X = 650, 700
	f.Y, opponent.Y = 450, 355
	f.On = true
	if in := parseInput(m.aiInput(f)); !in.Jump || !in.Right {
		t.Fatalf("expected pursuit of elevated opponent: %+v", in)
	}
	f.Atk = &ActiveAtk{}
	if in := parseInput(m.aiInput(f)); in != (Input{}) {
		t.Fatalf("CPU acted during attack recovery: %+v", in)
	}
}

func TestProjectileCancelOnlyWithinUltimate(t *testing.T) {
	m := rollbackMatch(t, 2)
	m.UltEffects = []*UltEffect{{F: 0, Specialized: &UltState{
		Active:   true,
		Box:      Rect{X: 220, Y: 25, W: 80, H: 80},
		Ultimate: &UltimateDef{Profile: UltProfile{Flags: []string{"clear"}}},
	}}}
	near := &Projectile{X: 240, Y: 50, W: 12, H: 12, VX: 3, Owner: -1, Life: 30}
	far := &Projectile{X: 500, Y: 50, W: 12, H: 12, VX: 3, Owner: -1, Life: 30}
	m.addProjectile(near)
	m.addProjectile(far)
	m.updateProjectiles()
	if len(m.Projectiles) != 1 || m.Projectiles[0] != far {
		t.Fatal("ultimate must clear only projectiles inside its hitbox")
	}
}
