package sim

import "testing"

func TestAquilesUltimateReturnsControlToGravity(t *testing.T) {
	m, err := NewOnlineMatch([]string{"aquiles", "robinson"}, 0, 53017)
	if err != nil {
		t.Fatal(err)
	}
	f, rival := m.Fighters[0], m.Fighters[1]
	f.X = m.Main.X + 20
	f.Y, f.VY, f.On = m.Main.Y-f.H-40, 2, false

	origin := Point{X: f.CX(), Y: f.CY()}
	u := &UltEffect{T: 1, Dur: 30, Specialized: &UltState{
		Ultimate: f.D.Ultimate, Origin: &origin, Triggered: true,
		OriginStock: f.Stocks, TargetStock: rival.Stocks,
	}}
	m.advanceSpecialized(u, f, rival)
	if f.VY != 2 || f.On {
		t.Fatalf("ultimate reset airborne physics: on=%v, vy=%v", f.On, f.VY)
	}

	m.GravityFactor = 1
	for i := 0; i < 30 && !f.On; i++ {
		m.updateFighter(f, Input{})
		m.advanceSpecialized(u, f, rival)
	}
	if !f.On || f.Y+f.H != m.Main.Y {
		t.Fatalf("Aquiles never landed during his ultimate: y=%v, vy=%v", f.Y, f.VY)
	}
}
