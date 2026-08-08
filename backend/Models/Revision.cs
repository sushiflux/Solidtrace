using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Revi.Backend.Models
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

        public void CalculateHash()
        {
            var dataToHash = $"{ProjectId}{OldValue}{NewValue}{Reason}{DeviceOrIP}{Timestamp:O}{ApprovedBy}{ExecutedBy}{PreviousHash}{Version}";
            
            using var sha256 = SHA256.Create();
            var hashBytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(dataToHash));
            CurrentHash = Convert.ToBase64String(hashBytes);
        }
    }
}
