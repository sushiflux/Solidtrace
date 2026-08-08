using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Revi.Backend.Models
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
        
        public List<RevisionMedia> Media { get; set; } = new();
    }
}
