using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    public class Revision
    {
        [Key]
        public int Id { get; set; }
        
        public int ProjectId { get; set; }
        [JsonIgnore]
        public Project? Project { get; set; }

        public string OldValue { get; set; } = string.Empty;
        public string NewValue { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
        public string DeviceOrIP { get; set; } = string.Empty;
        public DateTime Timestamp { get; set; } = DateTime.UtcNow;
        
        public string ApprovedBy { get; set; } = string.Empty;
        public string ExecutedBy { get; set; } = string.Empty;

        // Hash Chaining Properties
        public string PreviousHash { get; set; } = string.Empty;
        public string CurrentHash { get; set; } = string.Empty;

        // Historized flag: if true, this is an old version of the revision, replaced by a newer one.
        public bool IsHistorized { get; set; } = false;

        // New Fields for Card Design
        public string Version { get; set; } = "1.0";
        public List<RevisionEntry> Entries { get; set; } = new();

        // Verweist auf eine andere Revision im selben Projekt, die durch diese hier bewusst
        // ersetzt wurde (ueber den "Ersetzen"-Button). Die alte Revision selbst wird dabei NIE
        // veraendert - "ersetzt durch X" auf der alten Karte ergibt sich rein aus einer
        // Rueckwaerts-Suche (siehe ProjectsController), die Unveraenderlichkeit bleibt also intakt.
        public int? ReplacesRevisionId { get; set; }
        [JsonIgnore]
        public Revision? ReplacesRevision { get; set; }

        // Wird nicht in der DB gespeichert, sondern von ProjectsController.VerifyProjectChain
        // pro Abfrage frisch berechnet: true, solange Inhalt UND Verkettung zu dieser Revision
        // konsistent sind. False signalisiert eine Manipulation (z.B. direkt in der DB).
        [NotMapped]
        public bool IsValid { get; set; } = true;

        public void CalculateHash()
        {
            CurrentHash = ComputeHash();
        }

        // Reine Berechnung ohne Seiteneffekt - wird sowohl beim Anlegen (CalculateHash setzt
        // CurrentHash) als auch bei der spaeteren Verifikation (Vergleich mit dem gespeicherten
        // CurrentHash, siehe ProjectsController.VerifyProjectChain) verwendet.
        public string ComputeHash()
        {
            // Timestamp.Ticks statt {Timestamp:O}: SQL Server (datetime2) liefert beim Zurücklesen
            // DateTimeKind.Unspecified statt des urspruenglichen Kind.Utc - die "O"-Formatierung
            // haengt vom Kind ab (Suffix "Z" fehlt dann), Ticks dagegen sind Kind-unabhaengig und
            // damit stabil zwischen Erstellung und spaeterer Verifikation aus der DB.
            var dataToHash = $"{ProjectId}{OldValue}{NewValue}{Reason}{DeviceOrIP}{Timestamp.Ticks}{ApprovedBy}{ExecutedBy}{PreviousHash}{Version}{ReplacesRevisionId}{EntriesFingerprint()}";

            using var sha256 = SHA256.Create();
            var hashBytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(dataToHash));
            return Convert.ToBase64String(hashBytes);
        }

        // Nimmt die Beweismittel (Text/Badge/Medien) mit in den Hash auf - sonst koennte
        // jemand nachtraeglich einen Eintrag oder ein Bild aendern, ohne dass die Kette bricht.
        // Sortierung nach Id statt Einfuegereihenfolge: EF Core garantiert bei Include() keine
        // stabile Rueckgabereihenfolge fuer Collections, das wuerde sonst bei der spaeteren
        // Verifikation aus der DB einen falschen Alarm ausloesen koennen.
        private string EntriesFingerprint()
        {
            var sb = new StringBuilder();
            foreach (var entry in Entries.OrderBy(e => e.Id))
            {
                sb.Append('|').Append(entry.Badge).Append('|').Append(entry.Text).Append('|').Append(entry.IsRemoved);
                foreach (var media in entry.Media.OrderBy(m => m.Id))
                {
                    sb.Append('|').Append(media.FileName).Append('|').Append(media.FilePath).Append('|').Append(media.MediaType);
                    // Hash der tatsaechlichen Datei-Bytes, nicht nur der Metadaten - sonst koennte
                    // jemand die gespeicherten Bilddaten direkt in der DB austauschen (z.B. ein
                    // manipuliertes "Vorher/Nachher"-Foto unterschieben), ohne dass die Kette bricht.
                    if (media.Data.Length > 0)
                    {
                        using var mediaSha = SHA256.Create();
                        sb.Append('|').Append(Convert.ToBase64String(mediaSha.ComputeHash(media.Data)));
                    }
                }
            }
            return sb.ToString();
        }
    }
}
