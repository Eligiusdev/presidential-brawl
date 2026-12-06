package config

import (
	"strings"
	"testing"
)

func TestRenderRevision(t *testing.T) {
	valid := strings.Repeat("0123456789abcdef", 4)
	for _, tc := range []struct{ name, render, candidate, expected string }{
		{"Git SHA-1", "true", valid[:40], valid[:40]},
		{"Git SHA-256", "true", valid, valid},
		{"missing", "true", "", ""},
		{"abbreviated", "true", valid[:7], ""},
		{"invalid", "true", strings.Repeat("!", 40), ""},
		{"local", "", valid[:40], ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("RENDER", tc.render)
			t.Setenv("RENDER_GIT_COMMIT", tc.candidate)
			if got := Load(nil).Revision; got != tc.expected {
				t.Fatalf("revision = %q, want %q", got, tc.expected)
			}
		})
	}
}
