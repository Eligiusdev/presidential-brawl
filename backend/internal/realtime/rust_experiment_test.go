package realtime

import (
	"bytes"
	"compress/gzip"
	"encoding/binary"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/presidential-brawl/engine"
)

// Go generates authoritative protobuf frames once. Both codecs read exactly these bytes.
func TestExportRustComparison(t *testing.T) {
	dir := os.Getenv("PB_EXPERIMENT_DIR")
	if dir == "" {
		t.Skip("set PB_EXPERIMENT_DIR to export the isolated Rust comparison corpus")
	}
	for _, seats := range []int{2, 4, 6, 8} {
		path := filepath.Join(dir, fmt.Sprintf("%d.bin", seats))
		var corpus bytes.Buffer
		ids := []string{"bolivar", "aquiles", "lincoln", "robinson", "petro", "obama", "musashi", "napoleon"}
		for run := 0; run < 25; run++ {
			match, err := sim.NewOnlineMatch(ids[:seats], run%12, uint32(53017+run))
			if err != nil {
				t.Fatal(err)
			}
			for frame := 0; frame < 240; frame++ {
				inputs := make([][]string, seats)
				for slot := range inputs {
					dir := "right"
					if (slot+frame/35)%2 == 1 {
						dir = "left"
					}
					inputs[slot] = []string{dir, "light"}
					if (frame+slot)%23 == 0 {
						inputs[slot] = []string{dir, "jump", "heavy"}
					}
					if (frame+3*slot)%39 == 0 {
						inputs[slot] = []string{dir, "special"}
					}
				}
				match.Step(inputs)
				if frame%8 != 0 {
					continue
				}
				raw, err := encodeSnapshotBinary(match.NetworkSnapshot(make([]int, seats), nil))
				if err != nil {
					t.Fatal(err)
				}
				_ = binary.Write(&corpus, binary.LittleEndian, uint32(len(raw)))
				corpus.Write(raw)
			}
		}
		if err := os.WriteFile(path, corpus.Bytes(), 0600); err != nil {
			t.Fatal(err)
		}
	}
}

func TestBenchmarkGoCompact(t *testing.T) {
	dir := os.Getenv("PB_EXPERIMENT_DIR")
	if dir == "" {
		t.Skip("opt-in benchmark")
	}
	for _, seats := range []int{2, 4, 6, 8} {
		data, err := os.ReadFile(filepath.Join(dir, fmt.Sprintf("%d.bin", seats)))
		if err != nil {
			t.Fatal(err)
		}
		var frames [][]byte
		for len(data) != 0 {
			n := int(binary.LittleEndian.Uint32(data))
			frames = append(frames, data[4:4+n])
			data = data[4+n:]
		}
		report := make([]int64, 0, 8*len(frames))
		var before, after int
		for _, raw := range frames {
			packed := compactSnapshot(raw)
			if !bytes.Equal(packed, raw) {
				reader, err := gzip.NewReader(bytes.NewReader(packed))
				if err != nil {
					t.Fatal(err)
				}
				restored, err := io.ReadAll(reader)
				if err != nil || !bytes.Equal(raw, restored) {
					t.Fatal("Go round-trip mismatch")
				}
				if err := reader.Close(); err != nil {
					t.Fatal(err)
				}
			}
			before += len(raw)
			after += len(packed)
		}
		for range 8 {
			for _, raw := range frames {
				start := time.Now()
				packed := compactSnapshot(raw)
				report = append(report, time.Since(start).Nanoseconds())
				if len(packed) == 0 {
					t.Fatal("missing result")
				}
			}
		}
		slices.Sort(report)
		fmt.Printf("go,%d,%d,%d,%d,%d,%d,%d\n", seats, len(frames), before, after, report[len(report)/2], report[(len(report)*95+99)/100-1], report[(len(report)*99+99)/100-1])
	}
}

func TestRustGzipCompatibility(t *testing.T) {
	dir := os.Getenv("PB_EXPERIMENT_DIR")
	if dir == "" {
		t.Skip("opt-in cross-language round trip")
	}
	for _, level := range []int{1, 3, 6} {
		for _, seats := range []int{2, 4, 6, 8} {
			reference, err := os.ReadFile(filepath.Join(dir, fmt.Sprintf("%d.bin", seats)))
			if err != nil {
				t.Fatal(err)
			}
			compressed, err := os.ReadFile(filepath.Join(dir, fmt.Sprintf("%d.rust%d.bin", seats, level)))
			if err != nil {
				t.Fatal(err)
			}
			for len(reference) != 0 {
				if len(reference) < 4 || len(compressed) < 4 {
					t.Fatal("missing frame header")
				}
				size, sizeRust := int(binary.LittleEndian.Uint32(reference)), int(binary.LittleEndian.Uint32(compressed))
				if size > len(reference)-4 || sizeRust > len(compressed)-4 {
					t.Fatal("partial frame")
				}
				input, result := reference[4:4+size], compressed[4:4+sizeRust]
				if !bytes.Equal(input, result) {
					reader, err := gzip.NewReader(bytes.NewReader(result))
					if err != nil {
						t.Fatal(err)
					}
					reader.Multistream(false)
					restored, err := io.ReadAll(reader)
					if err != nil || !bytes.Equal(input, restored) {
						t.Fatal("Rust GZIP changed the Go protobuf")
					}
					if len(result) >= len(input) || len(input) < 2048 {
						t.Fatal("Rust compact threshold changed")
					}
					if err := reader.Close(); err != nil {
						t.Fatal(err)
					}
				}
				reference, compressed = reference[4+size:], compressed[4+sizeRust:]
			}
			if len(compressed) != 0 {
				t.Fatal("unexpected additional Rust frames")
			}
		}
	}
}
