using System.ComponentModel.DataAnnotations;

namespace Solidtrace.Backend.Models
{
    // Zwischenspeicher fuer eine hochgeladene Datei, BEVOR sie einer Revision zugeordnet ist:
    // der Upload-Dialog laedt die Datei sofort hoch (MediaController.Upload), aber welche
    // Revision sie am Ende gehoert, steht erst beim Absenden des Formulars fest
    // (ProjectsController.CreateRevision). Der Blob wird dort in ein unveraenderliches
    // RevisionMedia uebernommen und danach wieder geloescht - im Gegensatz zu RevisionMedia
    // ist MediaBlob also bewusst NICHT unveraenderlich/dauerhaft.
    public class MediaBlob
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        public string FileName { get; set; } = string.Empty;
        public string MediaType { get; set; } = string.Empty;
        public string ContentType { get; set; } = "application/octet-stream";
        public byte[] Data { get; set; } = Array.Empty<byte>();

        public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
        public string UploadedByUserId { get; set; } = string.Empty;
    }
}
