package sim

import "testing"

func TestStyledAIPressurePunishDistance(t *testing.T) {
	for _, tc := range []struct {
		name, style    string
		distance       float64
		opponentAttack *ActiveAtk
		want           Input
	}{
		{"pressure follows amid cooldown", "pressure", 124, nil, Input{Right: true}},
		{"punish backs from live hitbox", "punish", 78, &ActiveAtk{T: 5, Spec: &MoveData{Dur: 25, Ph: []PhaseData{{A: []int{3, 10}, HB: &BoxDef{}}}}}, Input{Left: true}},
		{"distance backs out of close range", "distance", 111, nil, Input{Left: true}},
		{"distance keeps preferred range", "distance", 203, nil, Input{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			m := rollbackMatch(t, 2)
			m.Cfg.AIStyle = tc.style
			f, rival := m.Fighters[1], m.Fighters[0]
			f.X, f.Y, f.Pl, f.On, f.AICool = 630, 430, nil, true, 2
			rival.X, rival.Y, rival.Atk = f.X+tc.distance, f.Y, tc.opponentAttack
			if got := parseInput(m.aiInput(f)); got != tc.want {
				t.Fatalf("got %+v, want %+v", got, tc.want)
			}
		})
	}

	attack := &ActiveAtk{T: 15, Spec: &MoveData{Dur: 28, Ph: []PhaseData{{A: []int{3, 8}, HB: &BoxDef{}}}}}
	if !opponentRecovering(attack) {
		t.Fatal("expected explicit punish window after last active tick")
	}
	attack.T = 5
	if opponentRecovering(attack) {
		t.Fatal("should not punish while an attack is active")
	}
}

func TestStyledAISettingsAndCheckpoint(t *testing.T) {
	m, err := NewLocalMatch([]string{"bolivar", "aquiles"}, 0, 65, DefaultConfig(), "versus")
	if err != nil {
		t.Fatal(err)
	}
	f := m.Fighters[1]
	f.CPU, f.AICool = true, 20
	if !m.SetLiveRules(3, "off", "pressure") || f.AICool != 0 || m.Cfg.AIStyle != "pressure" || f.Difficulty != 3 {
		t.Fatal("valid style was not applied immediately")
	}
	if m.SetLiveRules(1, "normal", "bad-value") || m.Cfg.Hazard != "off" || f.Difficulty != 3 {
		t.Fatal("invalid style changed the existing rules")
	}
	for range 30 {
		m.Step(nil)
	}
	checkpoint := m.Save()
	for range 120 {
		m.Step(nil)
	}
	want := hashMatch(t, m)
	m.Restore(checkpoint)
	if m.Cfg.AIStyle != "pressure" {
		t.Fatal("style lost on restore")
	}
	for range 120 {
		m.Step(nil)
	}
	if hashMatch(t, m) != want {
		t.Fatal("CPU rerun was not deterministic")
	}
	if !m.SetLiveRules(1, "normal", "") || m.Cfg.AIStyle != "" {
		t.Fatal("cannot return to balanced")
	}
}
