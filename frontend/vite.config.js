import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'child_process';
import { existsSync } from 'fs';
// Im Docker-Dev-Container ist nur ./frontend gemountet, nicht das restliche Repo -
// .git wird deshalb zusaetzlich nach /repo/.git gemountet (siehe docker-compose.yml).
// Bei einem lokalen/CI-Build ausserhalb Docker existiert /repo nicht, dort greift
// stattdessen das normale .git im aktuellen Arbeitsverzeichnis.
var commitCount = '0';
try {
    var gitDir = existsSync('/repo/.git') ? '--git-dir=/repo/.git' : '';
    commitCount = execSync("git ".concat(gitDir, " rev-list --count HEAD").trim()).toString().trim();
}
catch (e) { }
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    define: {
        __COMMIT_COUNT__: JSON.stringify(commitCount)
    },
    server: {
        // Reiner Dev-Server, nie oeffentlich erreichbar - wird u.a. ueber wechselnde
        // Docker-interne Hostnamen angesprochen (z.B. aus dem Playwright-Testcontainer heraus),
        // die Vites Standard-Host-Pruefung sonst ablehnt.
        allowedHosts: true,
        proxy: {
            '/api': {
                target: 'http://solidtrace-backend:5041',
                changeOrigin: true,
                secure: false
            }
        }
    }
});
