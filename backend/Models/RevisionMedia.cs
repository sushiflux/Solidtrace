using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    public class RevisionMedia
    {
        [Key]
        public int Id { get; set; }
        public int RevisionEntryId { get; set; }
        [JsonIgnore]
        public RevisionEntry? RevisionEntry { get; set; }

        public string FileName { get; set; } = string.Empty;

        // Download-URL, zeigt auf MediaController.GetRevisionMedia (nicht mehr auf eine
        // statische Datei) - wird beim Anlegen aus BlobId berechnet und danach nie mehr
        // veraendert (RevisionMedia ist unveraenderlich, siehe SolidtraceDbContext-Guard).
        public string FilePath { get; set; } = string.Empty;
        public string MediaType { get; set; } = string.Empty; // "Image" or "Video"

        // Stabiler, im Voraus bekannter Bezeichner fuer die Download-URL (siehe FilePath) -
        // unabhaengig vom Auto-Increment-Id, damit FilePath schon beim Erzeugen des Objekts
        // feststeht, bevor die Zeile in der DB einen Id bekommt.
        public Guid BlobId { get; set; } = Guid.NewGuid();

        // Die eigentliche Datei liegt komplett in der Datenbank, nicht mehr auf der Festplatte -
        // damit gehoert sie zum normalen DB-Backup und braucht kein eigenes Dateisystem-Backup.
        public byte[] Data { get; set; } = Array.Empty<byte>();
        public string ContentType { get; set; } = "application/octet-stream";
    }
}
