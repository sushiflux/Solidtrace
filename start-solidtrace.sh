#!/usr/bin/env bash
# Bash-Äquivalent zu start-solidtrace.ps1 für macOS/Linux.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/docker-compose.yml"
COMPOSE=(docker compose -f "$COMPOSE_FILE" --project-directory "$SCRIPT_DIR")

# Git-Hooks verdrahten (Sicherung von intern/ nach jedem Commit)
[ -d "$SCRIPT_DIR/.git" ] && git -C "$SCRIPT_DIR" config core.hooksPath scripts/git-hooks 2>/dev/null || true

BACKEND_URL="http://localhost:5041/swagger"
FRONTEND_URL="http://localhost:5173"

banner() {
    echo ""
    echo "====================================================="
    echo "  $1"
    echo "====================================================="
}

stop_solidtrace() {
    echo ""
    echo "[*] System wird heruntergefahren..."
    echo "    Beende alle Docker Container..."
    "${COMPOSE[@]}" stop
    echo "✅ Solidtrace wurde erfolgreich beendet."
    echo ""
}

wait_for_endpoint() {
    local url="$1" name="$2" timeout="${3:-120}" elapsed=0
    while [ "$elapsed" -lt "$timeout" ]; do
        if curl -s -o /dev/null -w "%{http_code}" --max-time 3 "$url" | grep -qE '^[1-4][0-9][0-9]$'; then
            return 0
        fi
        sleep 3
        elapsed=$((elapsed + 3))
    done
    echo "⚠️  $name war nach ${timeout}s nicht erreichbar. Zeige Logs:"
    "${COMPOSE[@]}" logs --tail=50
    return 1
}

if [ "${1:-}" = "--down" ] || [ "${1:-}" = "-down" ]; then
    stop_solidtrace
    exit 0
fi

banner "🚀 Starte Solidtrace (Revisions-App) Dashboard"
echo ""
echo "Die gesamte Anwendung (Datenbank, Backend & Frontend) wird nun isoliert in Docker gestartet."
echo ""

# --- Voraussetzungen prüfen ---
if ! command -v docker >/dev/null 2>&1; then
    echo "❌ Docker wurde nicht gefunden. Bitte installiere Docker Desktop: https://www.docker.com/products/docker-desktop/"
    exit 1
fi

if ! docker info >/dev/null 2>&1; then
    echo "❌ Docker Daemon läuft nicht. Bitte starte Docker Desktop/den Docker-Dienst und versuche es erneut."
    exit 1
fi

if [ ! -f "$SCRIPT_DIR/.env" ]; then
    echo "❌ Keine .env-Datei gefunden. Kopiere .env.example zu .env und passe die Werte an."
    exit 1
fi

# --- Start ---
echo "[1/2] Starte Docker Compose..."
if ! "${COMPOSE[@]}" up -d --build; then
    echo ""
    echo "❌ Docker Compose Start fehlgeschlagen."
    echo "    Logs der letzten Ausführung:"
    "${COMPOSE[@]}" logs --tail=50
    exit 1
fi

echo ""
echo "Das Backend und Frontend kompilieren nun im Hintergrund (in Linux-Containern)."

# --- Auf Bereitschaft warten (statt fixer Wartezeit) ---
echo "[2/2] Warte, bis Backend & Frontend erreichbar sind..."

backend_ready=0
frontend_ready=0
wait_for_endpoint "$BACKEND_URL" "Backend" && backend_ready=1
wait_for_endpoint "$FRONTEND_URL" "Frontend" && frontend_ready=1

if [ "$backend_ready" -ne 1 ] || [ "$frontend_ready" -ne 1 ]; then
    echo ""
    echo "❌ Start unvollständig. Prüfe die Logs oben. Container laufen weiter im Hintergrund."
    exit 1
fi

banner "✅ Solidtrace läuft!"
echo " 🔗 Frontend: $FRONTEND_URL"
echo " 🔗 Backend (API): $BACKEND_URL"
echo "====================================================="
echo ""
echo "Drücke Enter, um das System sauber herunterzufahren..."
echo "(Oder führe './start-solidtrace.sh --down' in einem anderen Terminal aus)"

# `|| true` fängt EOF auf stdin ab (z.B. nicht-interaktive Shell), damit
# der Cleanup unten trotzdem läuft statt durch `set -e` übersprungen zu werden.
read -r _ || true

stop_solidtrace
