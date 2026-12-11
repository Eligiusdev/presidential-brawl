package sim

import (
	"crypto/sha256"
	"fmt"
	"testing"
)

type contactDensityCase struct {
	name             string
	players, cluster int
}

var contactDensityCases = []contactDensityCase{
	{"duel", 2, 2}, {"four", 4, 4}, {"two-clusters-of-four", 8, 4}, {"eight-clustered", 8, 8},
}

type contactDensityFixture struct {
	match    *Match
	fighters []Fighter
	attacks  []ActiveAtk
	rngReset func()
}

func newContactDensityFixture(t testing.TB, tc contactDensityCase, individual bool) *contactDensityFixture {
	t.Helper()
	m := contactFixture(t, tc.players, individual)
	x := &contactDensityFixture{match: m, fighters: make([]Fighter, tc.players), attacks: make([]ActiveAtk, tc.players)}
	rng, vis := *m.RNG, *m.VisRNG
	x.rngReset = func() { *m.RNG = rng; *m.VisRNG = vis }
	box := &BoxDef{FX: -60, Y: -90, W: 124, H: 100}
	spec := &MoveData{Dur: 60, Individual: individual, Ph: []PhaseData{
		{A: []int{1, 30}, HB: box, Dmg: 8},
		{A: []int{5, 20}, HB: box, Dmg: 4, Every: 3},
	}}
	for i, f := range m.Fighters {
		f.X = 140 + float64(i/tc.cluster)*300 + float64(i%tc.cluster)*2
		if i%2 != 0 {
			f.Face = -1
		}
		x.fighters[i] = *f
		x.attacks[i] = ActiveAtk{Spec: spec, Hits: make(map[string]bool, tc.players*2), T: 8}
	}
	return x
}

func (x *contactDensityFixture) reset() {
	m := x.match
	x.rngReset()
	m.Strikes = m.Strikes[:0]
	m.FloatTexts = m.FloatTexts[:0]
	m.Particles = m.Particles[:0]
	m.CrowdParticles = m.CrowdParticles[:0]
	m.SoundEvents = m.SoundEvents[:0]
	m.Shake, m.Freeze = 0, 0
	for i, f := range m.Fighters {
		*f = x.fighters[i]
		a := &x.attacks[i]
		clear(a.Hits)
		a.T, a.Armor, a.AR, a.Whiff = 8, false, false, false
		f.Atk = a
	}
}

func (x *contactDensityFixture) pass(individual bool) {
	if individual {
		x.match.resolveIndividualStrikes()
		return
	}
	for _, f := range x.match.Fighters {
		x.match.advanceAttack(f)
	}
}

// Golden digests are from main eda45cb, not the optimized implementation.
func TestContactDensityReplay(t *testing.T) {
	expected := map[string]string{
		"duel/individual=false":                 "ada36c0269bf11a2f61675ab33e7af6c494184dc0cfbce2bde6ab7b99cb28be9",
		"duel/individual=true":                  "c8f691985ad60fa9f6f0c881afd81def93f4371d7b5a67e112bb3d3310a11bb6",
		"four/individual=false":                 "4e22e60178c19689c6bf15dfc872b5f6d464c68e9bda6c6da1563c3a6953fa01",
		"four/individual=true":                  "5eb8eb7680b532be929a8661723e678b878abdb59c392f663d632ba55741561d",
		"two-clusters-of-four/individual=false": "6248e1dc27835b5cd7160cdf188a4d54d3272723e77b4f77358cc3b08f35d359",
		"two-clusters-of-four/individual=true":  "20d91f07a865c6b76411b7fc652ef95d6251fe1c16d156dcd3bd04c4a198fed0",
		"eight-clustered/individual=false":      "d535433e506e2d93cdaadfffbb826b807c9c476149a330e3edca37e2329d0a85",
		"eight-clustered/individual=true":       "64abdc2736ae85623a9ff3ac294d2d3034b6c0a655e1ddf36d98f3cf8667c395",
	}
	for _, tc := range contactDensityCases {
		for _, individual := range []bool{false, true} {
			name := fmt.Sprintf("%s/individual=%t", tc.name, individual)
			t.Run(name, func(t *testing.T) {
				x := newContactDensityFixture(t, tc, individual)
				h := sha256.New()
				applied := 0.0
				for i := 0; i < 16; i++ {
					x.reset()
					x.match.Frame = i
					x.match.Tick = uint32(i)
					// Alternate first contact, repeated hits and denied contacts.
					x.match.Fighters[i%tc.players].Inv = i % 3
					x.attacks[i%tc.players].T = 5 + i%6
					x.pass(individual)
					_, _ = h.Write([]byte(hashMatch(t, x.match)))
					for j, f := range x.match.Fighters {
						applied += f.Pct
						// Pending hits can write to an attack canceled by a prior impact.
						_, _ = fmt.Fprintf(h, "%d|%.5f|%d|%d;", j, f.Pct, f.Face, len(x.attacks[j].Hits))
					}
					x.pass(individual)
					_, _ = h.Write([]byte(hashMatch(t, x.match)))
				}
				if applied == 0 {
					t.Fatal("the fixture must reach damaging contact")
				}
				if got := fmt.Sprintf("%x", h.Sum(nil)); got != expected[name] {
					t.Fatalf("dense combat replay changed: got %s want %s", got, expected[name])
				}
			})
		}
	}
}

func BenchmarkContactDensityFresh(b *testing.B) {
	for _, tc := range contactDensityCases {
		for _, individual := range []bool{false, true} {
			b.Run(fmt.Sprintf("%s/individual=%t", tc.name, individual), func(b *testing.B) {
				x := newContactDensityFixture(b, tc, individual)
				x.reset()
				x.pass(individual) // Reuse normal effects buffers as in a sustained match.
				b.ReportAllocs()
				for b.Loop() {
					x.reset()
					x.pass(individual)
				}
			})
		}
	}
}
