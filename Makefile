.PHONY: up down logs ps build seed-info

# Einheitlicher Einstiegspunkt für alle Plattformen.
# Unter Windows/PowerShell: ./start-solidtrace.ps1 (bzw. ./start-solidtrace.ps1 -Down)
# Unter macOS/Linux:        ./start-solidtrace.sh  (bzw. ./start-solidtrace.sh --down)
# Dieses Makefile bündelt dieselben Docker-Compose-Befehle für alle,
# die lieber `make <target>` statt der Skripte nutzen.

up:
	docker compose up -d --build

down:
	docker compose stop

logs:
	docker compose logs -f --tail=100

ps:
	docker compose ps

build:
	docker compose build

# Demo-Nutzer (admin/admin, editor/editor) werden automatisch beim
# Backend-Start angelegt, siehe backend/Program.cs. Kein separater
# Seed-Schritt noetig. Passwort-Komplexitaet ist standardmaessig aus
# (Security:EnforcePasswordComplexity in appsettings.json).
seed-info:
	@echo "Seed-Daten werden automatisch beim Start erzeugt (siehe backend/Program.cs)."
	@echo "Login: admin / admin (Admin-Rolle), editor / editor (Editor-Rolle)."
