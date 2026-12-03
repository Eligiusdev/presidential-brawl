package sim

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

type renderFixture struct {
	Fighters [][14]float64
	Assists  [][4]float64
	Want     RenderBuffer
}

func TestExportRustRender(t *testing.T) {
	dir := os.Getenv("PB_EXPERIMENT_DIR")
	if dir == "" {
		t.Skip("opt-in Rust render fixture")
	}
	f, err := os.Create(filepath.Join(dir, "render.ndjson"))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	out := json.NewEncoder(f)
	ids := []string{"bolivar", "aquiles", "lincoln", "robinson", "petro", "obama", "musashi", "napoleon"}
	for _, seats := range []int{2, 4, 6, 8, 3} { // 3 is Tag 3v3, two active fighters.
		for run := 0; run < 20; run++ {
			var m *Match
			var err error
			if seats == 3 {
				m, err = NewTagMatch([2][3]string{{ids[0], ids[1], ids[2]}, {ids[3], ids[4], ids[5]}}, run%12, uint32(53017+run), DefaultConfig())
			} else {
				m, err = NewOnlineMatch(ids[:seats], run%12, uint32(53017+run))
			}
			if err != nil {
				t.Fatal(err)
			}
			for frame := 0; frame < 120; frame++ {
				input := make([][]string, len(m.Fighters))
				for i := range input {
					d := "right"
					if (i+frame/35)%2 != 0 {
						d = "left"
					}
					input[i] = []string{d, "light"}
					if (frame+i)%23 == 0 {
						input[i] = []string{d, "jump", "heavy"}
					}
					if frame%50 == 0 {
						input[i] = []string{"assistTap1"}
					}
					if frame%50 == 30 {
						input[i] = []string{"tagSwap2"}
					}
				}
				m.Step(input)
				if frame%5 != 0 {
					continue
				}
				var fixture renderFixture
				for _, p := range m.Fighters {
					var flags int
					if p.Atk != nil {
						flags |= 1
					}
					if p.On {
						flags |= 2
					}
					fixture.Fighters = append(fixture.Fighters, [14]float64{
						float64(p.Slot), p.X, p.Y, p.W, p.H, p.VX, p.Pct, p.Vote, float64(p.Face), float64(p.Stocks),
						float64(p.Dead), float64(p.Stun), float64(p.DashT), float64(flags),
					})
				}
				if m.Tag != nil {
					for _, team := range m.Tag.Teams {
						fixture.Assists = append(fixture.Assists, [4]float64{float64(team.AssistTicks), team.AssistX, team.AssistY, float64(team.AssistFacing)})
					}
				}
				m.WriteMatchRenderBuffer(&fixture.Want)
				if err := out.Encode(&fixture); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
}
