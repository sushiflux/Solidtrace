using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    // Projektbezogene Zugriffsvergabe: genau ein Eintrag pro (ProjectId, UserId), gepflegt vom
    // Owner (oder Admin). Der Owner selbst braucht keinen Eintrag - er hat implizit volle Rechte.
    public class ProjectMembership
    {
        [Key]
        public int Id { get; set; }

        public int ProjectId { get; set; }
        [JsonIgnore]
        public Project? Project { get; set; }

        public string UserId { get; set; } = string.Empty;
        [JsonIgnore]
        public AppUser? User { get; set; }

        public ProjectRole Role { get; set; }

        public string GrantedByUserId { get; set; } = string.Empty;
        [JsonIgnore]
        public AppUser? GrantedByUser { get; set; }

        public DateTime GrantedAt { get; set; } = DateTime.UtcNow;
    }
}
