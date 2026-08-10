# Kernaufgabe der Revisions-App (Arbeitstitel: Revi)

## Die Herausforderung
In kritischen IT-Infrastrukturen, Rechenzentren und KRITIS-Umgebungen (Kritische Infrastrukturen) ändern Techniker, Administratoren und Dienstleister täglich Konfigurationen, tauschen Hardware aus oder aktualisieren Software. 

Die **Gefahr**: Wenn bei einem Audit (z. B. nach ISO 27001), einem Sicherheitsvorfall oder einem Systemausfall nachvollzogen werden muss, *wer*, *wann*, *warum* und *wie* eine Änderung vorgenommen hat, gibt es oft nur lückenhafte E-Mails, Excel-Listen oder unvollständige Tickets. Nachträgliche Manipulationen an Dokumentationen sind schwer nachzuweisen.

---

## Die Kernaufgabe der App
Die primäre Aufgabe der App ist die **kryptografisch abgesicherte, unveränderliche Dokumentation (Revisionssicherheit) von Projekten und Systemänderungen.** 

Sie fungiert als das "digitale, unbestechliche Gedächtnis" eines Unternehmens. Sobald ein Eintrag gespeichert ist, ist er in Stein gemeißelt. 

### Die 4 Säulen der App:

#### 1. Lückenlose Nachvollziehbarkeit (W-Fragen)
Jeder Eintrag zwingt den Ersteller zur Beantwortung der wesentlichen W-Fragen:
*   **Wer?** (Eingeloggter Benutzer, IP-Adresse)
*   **Wann?** (Serverseitiger, nicht manipulierbarer Zeitstempel)
*   **Wo?** (Zugehöriges Projekt / System)
*   **Was?** (Alter Zustand vs. Neuer Zustand, Beweisbilder/Dokumente)
*   **Warum?** (Begründung für die Änderung, z.B. Ticket-Nummer)
*   **Wer hat es freigegeben?** (Vier-Augen-Prinzip, Genehmiger)

#### 2. Kryptografische Versiegelung (Das Blockchain-Prinzip)
Um Revisionssicherheit technisch zu garantieren, nutzt die App eine **Hash-Kette (Chaining)**:
*   Jede neue Revision berechnet einen digitalen Fingerabdruck (Hash) aus ihren eigenen Daten (Text, Bilder, Metadaten) **UND** dem Hash der vorherigen Revision.
*   *Der Effekt:* Wenn jemand nachträglich (z. B. direkt in der Datenbank) ein altes Wort oder Bild ändert, bricht die gesamte Kette ab diesem Punkt. Die App erkennt die Manipulation sofort als "Invalid".

#### 3. Beweissicherung durch Medien (Evidenz)
Text allein reicht oft nicht. Die App zwingt den Nutzer (bzw. ermöglicht ihm), Beweise in Form von Medien hochzuladen:
*   Vorher-/Nachher-Bilder eines Serverschranks.
*   Screenshots von Firewall-Regeln vor und nach dem Update.
*   PDF-Protokolle von Dienstleistern.

#### 4. Strikte Rollentrennung & Sicherheit
*   **Admins:** Verwalten nur die Applikation, Rollen und globale Einstellungen (Sie dürfen keine operativen Revisionen schreiben, um Missbrauch zu verhindern).
*   **Editoren / Techniker:** Dokumentieren die tatsächliche Arbeit an den Systemen.
*   **Auditoren / Viewer:** Haben nur lesenden Zugriff (z.B. für TÜV-Prüfer oder interne Compliance-Beauftragte), um die Historie und Zertifikate zu prüfen.

---

## Der Business-Wert (Why it matters)
*   **Nachweisführung:** Bei einem Audit oder einer behördlichen Prüfung liefert die App auf Knopfdruck eine manipulationssichere, lückenlose Historie als Beleg. (Ob das im Einzelfall die formalen Anforderungen bestimmter Regularien erfüllt, ist eine rechtliche Einschätzung, keine Aussage der App selbst.)
*   **Haftungsschutz (CYA - Cover Your Ass):** Wenn ein System nach dem Einsatz eines externen Dienstleisters ausfällt, beweist die lückenlose Historie exakt den Zustand vor und nach dem Einsatz.
*   **Wissenstransfer:** Die Historie dient als Wissensdatenbank. Jeder neue Mitarbeiter sieht sofort, warum ein System 2024 genau so konfiguriert wurde, wie es heute ist.

> [!IMPORTANT]
> **Zusammenfassend:** Die App ist kein klassisches Projektmanagement-Tool (wie Jira oder Trello) und auch kein reines Wiki (wie Confluence). Sie ist ein **digitaler Notar** für IT- und Infrastrukturänderungen.
