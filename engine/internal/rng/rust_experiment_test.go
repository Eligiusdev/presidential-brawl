package rng

import (
	"encoding/binary"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

func TestExportRustRNG(t *testing.T) {
	dir := os.Getenv("PB_EXPERIMENT_DIR")
	if dir == "" {
		t.Skip("opt-in Rust fixture")
	}
	f, err := os.Create(filepath.Join(dir, "rng.bin"))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	out := make([]byte, 0, 100*256*8)
	for seedIndex := 0; seedIndex < 100; seedIndex++ {
		r := NewRNG(uint32(seedIndex) * 0x07638893)
		for range 256 {
			out = binary.LittleEndian.AppendUint32(out, r.State())
			out = binary.LittleEndian.AppendUint32(out, r.Uint32())
		}
	}
	if n, err := f.Write(out); err != nil || n != len(out) {
		t.Fatal(fmt.Sprintf("RNG fixture write: %d, %v", n, err))
	}
}
