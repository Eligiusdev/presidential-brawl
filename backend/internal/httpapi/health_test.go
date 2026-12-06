package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	sim "github.com/presidential-brawl/engine"
	"github.com/presidential-brawl/server/contract"
)

func TestHealthIncludesOnlyKnownRevision(t *testing.T) {
	for _, revision := range []string{"", strings.Repeat("a", 40)} {
		mux := http.NewServeMux()
		RegisterRoutes(mux, nil, revision)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/health", nil))
		if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("health must remain available and uncached", w.Code, w.Header())
		}
		var out healthResponse
		if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		if out.Status != "ok" || out.Rooms != "state-ws" || out.RoomProtocol != contract.Protocol ||
			out.MoveBookVersion != sim.Data().MoveBookVersion || out.Revision != revision {
			t.Fatalf("unexpected health response: %+v", out)
		}
		if revision == "" && strings.Contains(w.Body.String(), `"revision"`) {
			t.Fatal("health should omit an unavailable revision")
		}
	}
}
