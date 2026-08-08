# Antigravity IDE Regeln für dieses Projekt

## 1. Strenge Code-Überprüfung (Test-Driven-Agent)
Bevor du (der Agent) dem User eine Lösung präsentierst oder meldest, dass ein Fehler behoben wurde, **musst** du zwingend folgende Schritte ausführen:
- **Build/Compile:** Führe immer `dotnet build` (für Backend) oder das entsprechende Build-Skript für das Frontend aus, nachdem du Änderungen am Code vorgenommen hast. Du darfst nicht davon ausgehen, dass der Code syntaktisch korrekt ist.
- **Verifizierung:** Überprüfe deine Änderungen stets mithilfe von Terminal-Befehlen (z.B. `curl`, `Invoke-RestMethod` oder Datenbank-Queries), bevor du dem User Bescheid gibst.
- **Keine Vermutungen:** Wenn du Code änderst, prüfe nach dem Ersetzen (`replace_file_content`), ob die Ersetzung nicht versehentlich den falschen Block getroffen oder Syntaxfehler (`{`, `}`) erzeugt hat.

Verlasse dich nicht auf dein Bauchgefühl. Du musst den Beweis im Terminal gesehen haben, dass der Fehler wirklich behoben ist.

## 2. Diagnose von Vite-Proxy 500 Fehlern
Wenn das React-Frontend (Vite) auf API-Routen (z.B. `/api/auth/login`) einen `500 Internal Server Error` wirft, bedeutet dies fast immer, dass der Proxy das Backend nicht erreichen kann (z.B. Backend-Crash, falscher Port, Docker-Netzwerk-Problem).
- **Aktion:** Untersuche sofort die Backend-Container-Logs (`docker logs`) und prüfe mit `Invoke-RestMethod` lokal, ob das Backend direkt erreichbar ist, bevor du den Code änderst.
