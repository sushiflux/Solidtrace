[CmdletBinding()]
param(
    # Fährt eine laufende Instanz sauber herunter, ohne neu zu starten.
    [switch]$Down
)

$ErrorActionPreference = "Stop"
$ComposeFile = Join-Path $PSScriptRoot "docker-compose.yml"
$ComposeArgs = @("-f", $ComposeFile, "--project-directory", $PSScriptRoot)

# Git-Hooks verdrahten (Sicherung von intern/ nach jedem Commit)
if (Test-Path -LiteralPath (Join-Path $PSScriptRoot ".git")) {
    try { & git -C $PSScriptRoot config core.hooksPath scripts/git-hooks 2>$null | Out-Null } catch { }
}

function Write-Banner {
    param([string]$Text, [string]$Color = "Cyan")
    Write-Host ""
    Write-Host "=====================================================" -ForegroundColor $Color
    Write-Host "  $Text" -ForegroundColor White
    Write-Host "=====================================================" -ForegroundColor $Color
}

function Stop-Solidtrace {
    Write-Host ""
    Write-Host "[*] System wird heruntergefahren..." -ForegroundColor Yellow
    Write-Host "    Beende alle Docker Container..." -ForegroundColor DarkGray
    docker compose @ComposeArgs stop
    if ($LASTEXITCODE -ne 0) {
        Write-Host "⚠️  Container konnten nicht sauber gestoppt werden (Exit Code $LASTEXITCODE)." -ForegroundColor Red
        exit $LASTEXITCODE
    }
    Write-Host "✅ Solidtrace wurde erfolgreich beendet." -ForegroundColor Green
    Write-Host ""
}

if ($Down) {
    Stop-Solidtrace
    exit 0
}

Write-Banner "🚀 Starte Solidtrace (Revisions-App) Dashboard"
Write-Host ""
Write-Host "Die gesamte Anwendung (Datenbank, Backend & Frontend) wird nun isoliert in Docker gestartet." -ForegroundColor Yellow
Write-Host "Dadurch umgehen wir alle Windows Defender / App Control Blockaden!" -ForegroundColor Green
Write-Host ""

# --- Voraussetzungen prüfen ---
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Docker wurde nicht gefunden. Bitte installiere Docker Desktop: https://www.docker.com/products/docker-desktop/" -ForegroundColor Red
    exit 1
}

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Docker Daemon läuft nicht. Bitte starte Docker Desktop und versuche es erneut." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path (Join-Path $PSScriptRoot ".env"))) {
    Write-Host "❌ Keine .env-Datei gefunden. Kopiere .env.example zu .env und passe die Werte an." -ForegroundColor Red
    exit 1
}

# --- Start ---
Write-Host "[1/2] Starte Docker Compose..." -ForegroundColor Yellow
docker compose @ComposeArgs up -d --build
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "❌ Docker Compose Start fehlgeschlagen (Exit Code $LASTEXITCODE)." -ForegroundColor Red
    Write-Host "    Logs der letzten Ausführung:" -ForegroundColor DarkGray
    docker compose @ComposeArgs logs --tail=50
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "Das Backend und Frontend kompilieren nun im Hintergrund (in Linux-Containern)." -ForegroundColor DarkGray

# --- Auf Bereitschaft warten (statt fixer Wartezeit) ---
Write-Host "[2/2] Warte, bis Backend & Frontend erreichbar sind..." -ForegroundColor Yellow

function Wait-ForEndpoint {
    param([string]$Url, [string]$Name, [int]$TimeoutSeconds = 120)
    $elapsed = 0
    while ($elapsed -lt $TimeoutSeconds) {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -lt 500) { return $true }
        } catch {
            # Server noch nicht bereit -> weiter warten
        }
        Start-Sleep -Seconds 3
        $elapsed += 3
    }
    Write-Host "⚠️  $Name war nach $TimeoutSeconds Sekunden nicht erreichbar. Zeige Logs:" -ForegroundColor Red
    docker compose @ComposeArgs logs --tail=50
    return $false
}

$backendReady = Wait-ForEndpoint -Url "http://localhost:5041/swagger" -Name "Backend"
$frontendReady = Wait-ForEndpoint -Url "http://localhost:5173" -Name "Frontend"

if (-not ($backendReady -and $frontendReady)) {
    Write-Host ""
    Write-Host "❌ Start unvollständig. Prüfe die Logs oben. Container laufen weiter im Hintergrund." -ForegroundColor Red
    exit 1
}

Write-Banner "✅ Solidtrace läuft!" -Color Green
Write-Host " 🔗 Frontend: http://localhost:5173" -ForegroundColor Blue
Write-Host " 🔗 Backend (API): http://localhost:5041/swagger" -ForegroundColor Blue
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Drücke eine beliebige Taste, um das System sauber herunterzufahren..." -ForegroundColor Magenta
Write-Host "(Oder führe './start-solidtrace.ps1 -Down' in einem anderen Fenster aus)" -ForegroundColor DarkGray

$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")

Stop-Solidtrace
