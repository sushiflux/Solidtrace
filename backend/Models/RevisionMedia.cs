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
        public string FilePath { get; set; } = string.Empty; // e.g. /uploads/abc.png
        public string MediaType { get; set; } = string.Empty; // "Image" or "Video"
    }
}
