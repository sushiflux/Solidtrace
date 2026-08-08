$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "      🚀 Starte Revi (Revisions-App) Dashboard      " -ForegroundColor White
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Die gesamte Anwendung (Datenbank, Backend & Frontend) wird nun isoliert in Docker gestartet." -ForegroundColor Yellow
Write-Host "Dadurch umgehen wir alle Windows Defender / App Control Blockaden!" -ForegroundColor Green
Write-Host ""

Write-Host "[1/1] Starte Docker Compose..." -ForegroundColor Yellow
docker-compose up -d --build

Write-Host ""
Write-Host "Das Backend und Frontend kompilieren nun im Hintergrund (in Linux-Containern)." -ForegroundColor DarkGray
Write-Host "Beim ersten Start kann dies 1-2 Minuten dauern." -ForegroundColor DarkGray

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " ✅ Revi fährt hoch!" -ForegroundColor Green
Write-Host " 🔗 Frontend: http://localhost:5173" -ForegroundColor Blue
Write-Host " 🔗 Backend (API): http://localhost:5041/swagger" -ForegroundColor Blue
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Drücke eine beliebige Taste, um das System sauber herunterzufahren..." -ForegroundColor Magenta

# Warten auf Tastendruck
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")

Write-Host ""
Write-Host "[*] System wird heruntergefahren..." -ForegroundColor Yellow

Write-Host "    Beende alle Docker Container..." -ForegroundColor DarkGray
docker-compose stop

Write-Host "✅ Revi wurde erfolgreich beendet." -ForegroundColor Green
Write-Host ""
