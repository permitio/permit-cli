package main

import (
    "encoding/json"
    "log"
    "net/http"
    "os"

    "github.com/permitio/permit-golang/v2"
)

func main() {
    client, err := permit.New(
        permit.WithAPIKey(os.Getenv("PERMIT_API_KEY")),
        permit.WithPDPURL("http://localhost:7766"),
    )
    if err != nil {
        log.Fatal(err)
    }

    http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
        user := permit.User{Key: "{{USER_ID}}"}
        resource := permit.Resource{Type: "{{RESOURCES}}"}

        permitted, err := client.Check(r.Context(), user, "{{ACTIONS}}", resource)
        if err != nil {
            // There is no decision, so nobody gets access.
            log.Print(err)
            reply(w, http.StatusInternalServerError,
                "The permission check failed.")
            return
        }
        if permitted {
            reply(w, http.StatusOK,
                "{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!")
        } else {
            reply(w, http.StatusForbidden,
                "{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!")
        }
    })

    log.Print("Listening on http://localhost:4000")
    log.Fatal(http.ListenAndServe("127.0.0.1:4000", nil))
}

func reply(w http.ResponseWriter, status int, result string) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    err := json.NewEncoder(w).Encode(map[string]string{"result": result})
    if err != nil {
        log.Print(err)
    }
}
