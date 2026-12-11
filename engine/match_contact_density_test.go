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

// Golden digests are from the unoptimized moves/replay build 69d7bbb, not the optimized implementation.
func TestContactDensityReplay(t *testing.T) {
	expected := map[string]string{
		"duel/individual=false":                 "df967213ae63f5c2d1dcb25340f4b845ee2085f3e0f85b2dc7f382ae0e9de3f7",
		"duel/individual=true":                  "4ee9b014c96f38e3114eb27f4ecec11981e02a179624e8bd0531d70e339734b4",
		"four/individual=false":                 "fc8e502fb88e469387a2492f5cde22d0c49d048551a2ba080cef5d61b563f558",
		"four/individual=true":                  "564494996c62ac05be626ad3684446dc11e1f296ead000905b0da67faaa35134",
		"two-clusters-of-four/individual=false": "76518f277b37dc6b1b8cf8cc69a3092420137f1a801f3b9c4fb0750c459ec259",
		"two-clusters-of-four/individual=true":  "ae632dd6362cffed773a61f14db99c9bd0aaef59e566932347a03adbd17940c7",
		"eight-clustered/individual=false":      "679af0973dc7acbd401e31766b9e3704c92052343a9f57c1f86dab0cc535e8f9",
		"eight-clustered/individual=true":       "e0864d98a6a68e0b498feaf4d99f632d80895e848d316e6c8a7be454da2408a8",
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
