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
		if f.On && !f.Cur.Jump {
			return []string{approach, "jump"}
		}
		if !f.On && dy < -92 && f.VY > 0 && f.AirJ > 0 && !f.Cur.Jump {
			return []string{approach, "jump"}
		}
		return []string{approach}
	}
	if dy > 58 && f.On && f.Pl != nil {
		return []string{"down", approach}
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
