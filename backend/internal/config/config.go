package config

import (
	"os"
	"strconv"
	"strings"
)

type Config struct {
	Port           int
	AllowedOrigins map[string]bool
	IsRender       bool
	Revision       string
}

func Load(args []string) Config {
	port := 3000
	for _, a := range args {
		if a == "--dev" {
			port = 3001
		}
	}
	if v := os.Getenv("PORT"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			port = n
		}
	}
	origins := map[string]bool{}
	for _, o := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
		o = strings.TrimSpace(o)
		if o != "" {
			origins[o] = true
		}
	}
	cfg := Config{Port: port, AllowedOrigins: origins, IsRender: os.Getenv("RENDER") != ""}
	if cfg.IsRender {
		cfg.Revision = publicRevision(os.Getenv("RENDER_GIT_COMMIT"))
	}
	return cfg
}

// Publish only a Git object ID, never an arbitrary environment value.
func publicRevision(value string) string {
	if len(value) != 40 && len(value) != 64 {
		return ""
	}
	for _, c := range value {
		if (c < '0' || c > '9') && (c < 'a' || c > 'f') {
			return ""
		}
	}
	return value
}
