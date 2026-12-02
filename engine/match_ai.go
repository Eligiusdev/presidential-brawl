package sim

import (
	"math"

	"github.com/presidential-brawl/engine/internal/rng"
)

func (m *Match) aiInput(f *Fighter) []string {
	state := f.AIRNG
	if state == 0 {
		state = uint32(f.Slot+1)*7919 + m.Seed
	}
	random := rng.NewRNG(state)
	defer func() { f.AIRNG = random.State() }()
	o := m.aliveOpponent(f)
	if o == nil || o.Dead > 0 || o.Stocks <= 0 || f.Dead > 0 || f.Stocks <= 0 || m.WinnerPi != nil {
		return nil
	}
	var out []string
	difficulty := clampInt(f.Difficulty, 0, 3)
	dx := o.CX() - f.CX()
	dy := o.CY() - f.CY()
	dist := math.Abs(dx)
	dir := 1
	if dx < 0 {
		dir = -1
	}

	// Recuperación: prioridad máxima.
	offstage := !f.On && (f.CX() < m.Main.X+18 || f.CX() > m.Main.X+m.Main.W-18)
	falling := f.Y > m.Main.Y+18
	if offstage || falling {
		if f.Wall != 0 && f.VY > 2.2 {
			if f.Wall == 1 {
				out = append(out, "right")
			} else {
				out = append(out, "left")
			}
			out = append(out, "jump")
			return out
		}
		if !f.On && f.AirJ > 0 && f.VY > -2 {
			out = append(out, "jump")
			if offstage {
				out = append(out, actionToward(m.Main.X+m.Main.W/2-f.CX()))
			}
			return out
		}
		if f.IsFloatZoner() && f.FloatT > 0 && !f.On && f.VY > 0 {
			return []string{"jump", actionToward(m.Main.X + m.Main.W/2 - f.CX())}
		}
		if !f.UpSpecUsed && f.VY > 3 {
			return []string{"jump", "heavy", actionToward(m.Main.X + m.Main.W/2 - f.CX())}
		}
		out = append(out, actionToward(m.Main.X+m.Main.W/2-f.CX()))
		if f.DashCD <= 0 {
			out = append(out, "dash")
		}
		return out
	}

	if f.Stun > 0 || f.Atk != nil || f.DashT > 0 {
		return nil
	}

	canMove := func(direction int) bool {
		next := f.CX() + float64(direction)*44
		if f.Pl != nil && f.On {
			return next > f.Pl.X && next < f.Pl.X+f.Pl.W
		}
		return next > m.Main.X && next < m.Main.X+m.Main.W
	}
	approach := directionAction(dir)
	retreat := directionAction(-dir)

	// Pursuit and elevation continue independently of the attack decision cadence.
	if dy < -54 {
		if m.Cfg.AIStyle == "distance" && dist < 180 {
			if dist < 140 && canMove(-dir) {
				return []string{retreat}
			}
			return nil
		}
		if f.On && !f.Cur.Jump {
			return []string{approach, "jump"}
		}
		if !f.On && dy < -92 && f.VY > 0 && f.AirJ > 0 && !f.Cur.Jump {
			return []string{approach, "jump"}
		}
		return []string{approach}
	}
	if dy > 58 && f.On && f.Pl != nil {
		if m.Cfg.AIStyle == "distance" && dist < 180 {
			return nil
		}
		return []string{"down", approach}
	}

	if m.Cfg.AIStyle != "" {
		return m.styledAI(f, o, random, difficulty, dir, dist, dy, canMove)
	}

	if f.AICool > 0 {
		f.AICool--
		if dist > 96 && canMove(dir) {
			return []string{approach}
		}
		if dist < 106 && f.AIStrafe < 0 && canMove(-dir) {
			return []string{retreat}
		}
		return nil
	}
	f.AICool = 13 - 2*difficulty + random.Int(7)
	f.AIStrafe = 0

	if f.Wpn > 0 && f.Ammo <= 0 && f.ReloadT <= 0 {
		return []string{"reload"}
	}
	if f.Wpn > 0 && f.Ammo > 0 && f.GunCD <= 0 && dist < 360 && math.Abs(dy) < 40 && f.Face == dir {
		return []string{"light"}
	}
	if f.Wpn == 0 && dist > 135 {
		for _, item := range m.Items {
			if overlaps(Rect{item.X, item.Y, item.W, item.H}, f.Rect()) {
				return []string{"light"}
			}
		}
	}
	if f.Vote >= 100 && o.Inv == 0 && dist < 240 && math.Abs(dy) < 70 && m.Cine == nil && m.Telegraph == nil {
		return []string{"ult"}
	}

	if dist < 105 && o.Atk != nil && o.Stun == 0 && canMove(-dir) &&
		random.Int(5) < difficulty+1 {
		f.AIStrafe = -1
		return []string{retreat}
	}
	if dist < 86 && math.Abs(dy) < 45 && o.Inv == 0 {
		if f.Face != dir {
			return []string{approach}
		}
		switch random.Int(5) {
		case 0:
			if f.On && !f.Cur.Jump {
				return []string{"jump", approach}
			}
		case 1:
			if canMove(-dir) {
				f.AIStrafe = -1
				return []string{retreat}
			}
		case 2:
			return []string{"heavy"}
		}
		return []string{"light"}
	}
	if dist > 80 && (canMove(dir) || !f.On) {
		if dist > 285 && f.DashCD <= 0 && random.Int(5) < difficulty {
			return []string{approach, "dash"}
		}
		return []string{approach}
	}
	return nil
}

// The balanced default remains byte-for-byte compatible for online checkpoints.
// Human seats never call styledAI; the only randomness is the fighter's saved RNG.
func validAIStyle(style string) bool {
	switch style {
	case "", "pressure", "punish", "distance":
		return true
	default:
		return false
	}
}

func opponentRecovering(atk *ActiveAtk) bool {
	if atk == nil || atk.Spec == nil {
		return false
	}
	last := 0
	for _, p := range atk.Spec.Ph {
		if len(p.A) == 2 && p.HB != nil {
			last = max(last, p.A[1])
		}
	}
	for _, shot := range atk.Spec.Sp {
		last = max(last, shot.T)
	}
	return atk.T > max(last, atk.Spec.Dur/3)
}

func (m *Match) styledAI(f, o *Fighter, random *rng.RNG, difficulty, dir int, distance, dy float64, canMove func(int) bool) []string {
	style := m.Cfg.AIStyle
	approach, retreat := directionAction(dir), directionAction(-dir)
	aligned := math.Abs(dy) < 44 && o.Inv == 0
	projectile := f.D != nil && f.D.Moves != nil && f.D.Moves.Neutral != nil && len(f.D.Moves.Neutral.Sp) > 0
	punish := opponentRecovering(o.Atk) || o.Stun > 3
	dashRoom := f.CX() + float64(dir)*136
	canDashIn := f.Pl == nil && f.On && dashRoom > m.Main.X+20 && dashRoom < m.Main.X+m.Main.W-20
	pace := func() []string {
		switch style {
		case "pressure":
			if distance > 44 && canMove(dir) {
				return []string{approach}
			}
		case "punish":
			if distance < 89 && !punish && canMove(-dir) {
				return []string{retreat}
			}
			if (distance > 138 || (punish && distance > 55)) && canMove(dir) {
				return []string{approach}
			}
		case "distance":
			if distance < 140 && canMove(-dir) {
				return []string{retreat}
			}
			if distance > 264 && canMove(dir) {
				return []string{approach}
			}
		}
		return nil
	}
	if f.AICool > 0 {
		f.AICool--
		return pace()
	}
	// Difficulty changes reaction delay and missed openings, never attack damage.
	f.AICool = 16 - 3*difficulty + random.Int(6)
	if random.Int(10) < 4-difficulty {
		return pace()
	}
	if f.Wpn > 0 && f.Ammo <= 0 && f.ReloadT <= 0 {
		return []string{"reload"}
	}
	if f.Face != dir && canMove(dir) {
		return []string{approach}
	}
	if aligned {
		if f.Vote >= 100 && distance < 210 && m.Cine == nil && m.Telegraph == nil &&
			(style != "punish" || punish) && (style != "distance" || distance > 95) {
			return []string{"ult"}
		}
		switch style {
		case "pressure":
			f.AICool = max(4, f.AICool-3)
			if distance < 92 {
				if random.Int(4) == 0 {
					return []string{"heavy"}
				}
				return []string{"light"}
			}
			if distance > 130 && distance < 290 && f.DashCD <= 0 && canDashIn {
				return []string{approach, "dash"}
			}
		case "punish":
			if distance < 103 && punish {
				return []string{"heavy"}
			}
			if distance < 85 && canMove(-dir) {
				return []string{retreat}
			}
			// Occasionally challenge a waiting opponent; do not make CPU mirrors freeze.
			if distance < 145 && random.Int(8) == 0 && canMove(dir) {
				return []string{approach, "light"}
			}
		case "distance":
			if f.Wpn > 0 && f.Ammo > 0 && f.GunCD <= 0 && distance >= 115 && distance < 350 {
				return []string{"light"}
			}
			if projectile && distance >= 115 && distance < 290 {
				return []string{"heavy"}
			}
			if distance < 94 && !canMove(-dir) {
				return []string{"light"}
			}
			if !projectile && distance < 190 && random.Int(4) == 0 && canMove(dir) {
				return []string{approach, "heavy"}
			}
		}
	}
	return pace()
}

func directionAction(direction int) string {
	if direction < 0 {
		return "left"
	}
	return "right"
}

func actionToward(d float64) string {
	if d > 12 {
		return "right"
	}
	if d < -12 {
		return "left"
	}
	return ""
}

func clampInt(v, a, b int) int {
	if v < a {
		return a
	}
	if v > b {
		return b
	}
	return v
}
