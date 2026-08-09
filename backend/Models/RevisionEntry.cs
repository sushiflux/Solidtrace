using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    public class RevisionEntry
    {
        [Key]
        public int Id { get; set; }
        public int RevisionId { get; set; }
        [JsonIgnore]
        public Revision? Revision { get; set; }
        
        public string Badge { get; set; } = string.Empty;
        public string Text { get; set; } = string.Empty;

        // Gesetzt, wenn dieser Eintrag beim "Ersetzen" einer Revision als entfernt markiert wurde.
        // Der Eintrag bleibt Teil der (unveraenderlichen) Revision und ihres Hashes - er wird nur
        // in der Anzeige durchgestrichen dargestellt, nie geloescht.
        public bool IsRemoved { get; set; } = false;

        public List<RevisionMedia> Media { get; set; } = new();
    }
}
