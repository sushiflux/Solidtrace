# Solidtrace

Revisionssichere Dokumentation von IT-Infrastruktur-Änderungen (Backend: ASP.NET Core / EF Core / MSSQL, Frontend: React / Vite).

## Setup

1. `.env.example` nach `.env` kopieren und `MSSQL_SA_PASSWORD` setzen.
2. Stack starten:
   - Windows: `./start-solidtrace.ps1` (Down: `./start-solidtrace.ps1 -Down`)
   - macOS/Linux: `./start-solidtrace.sh` (Down: `./start-solidtrace.sh --down`)
   - Alternativ via `make up` / `make down` / `make logs` (siehe [Makefile](Makefile))

Beide Start-Skripte prüfen Docker-Verfügbarkeit, bauen die Images, warten auf Health-Checks von Backend (`/swagger`) und Frontend, und zeigen bei Fehlern automatisch die letzten Logs.

- Frontend: http://localhost:5173
- Backend / Swagger: http://localhost:5041/swagger

## Zugangsdaten

Beim ersten Start werden automatisch Demo-Nutzer angelegt (siehe `backend/Program.cs`):

| Rolle | Benutzername | Passwort |
|---|---|---|
| Admin | `admin` | `admin` |
| Editor | `editor` | `editor` |

Die Passwort-Komplexitätsprüfung ist standardmäßig **deaktiviert** (`Security:EnforcePasswordComplexity` in `backend/appsettings.json`, Default `false`) — sonst würde `CreateAsync` für die einfachen Passwörter oben stillschweigend fehlschlagen. Für strengere Passwortregeln den Wert auf `true` setzen (bzw. Env-Var `Security__EnforcePasswordComplexity=true`).

## Architektur

- `docker-compose.yml` orchestriert MSSQL, Backend und Frontend. Backend/Frontend nutzen eigene `Dockerfile.dev` mit vorgewärmtem NuGet-/npm-Cache (Docker-Volumes `solidtrace_nuget_cache` / `solidtrace_npm_cache`), damit Neustarts nach dem ersten Build schnell sind.
- `.github/workflows/ci.yml` baut Backend und Frontend separat und führt zusätzlich einen Compose-Smoke-Test mit denselben Health-Checks wie lokal aus — "läuft lokal" und "läuft in CI" bedeuten dasselbe.
