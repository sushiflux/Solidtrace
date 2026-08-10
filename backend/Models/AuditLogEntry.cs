using System.ComponentModel.DataAnnotations;

namespace Solidtrace.Backend.Models
{
    // Append-only Protokoll fuer administrative/strukturelle Aktionen (wer hat ein Projekt
    // deaktiviert, wer hat Systemeinstellungen geaendert, ...) - bewusst getrennt von der
    // Revisions-Hash-Kette, die den fachlichen Inhalt (Projektaenderungen) absichert. Hier geht
    // es um die Nachvollziehbarkeit der Verwaltungsvorgaenge selbst. Wie Revisionen: einmal
    // geschrieben, nie mehr geaendert oder geloescht (siehe SolidtraceDbContext-Guard).
    public class AuditLogEntry
    {
        [Key]
        public int Id { get; set; }

        public DateTime Timestamp { get; set; } = DateTime.UtcNow;

        public string UserId { get; set; } = string.Empty;
        public string UserName { get; set; } = string.Empty;

        // Kurzer, stabiler Code statt Freitext, z.B. "ProjectDeactivated", "SystemSettingsChanged".
        public string Action { get; set; } = string.Empty;

        public string? EntityType { get; set; }
        public string? EntityId { get; set; }

        // Menschenlesbare Zusammenfassung fuer die Anzeige, z.B. "Projekt 'Firewall Core' deaktiviert".
        public string Details { get; set; } = string.Empty;
    }
}
