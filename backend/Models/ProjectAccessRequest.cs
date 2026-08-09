using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    // Anfrage eines Users an den Projekt-Owner um Viewer- oder Editor-Zugriff. Wird beim
    // Genehmigen in einen ProjectMembership-Eintrag umgewandelt, die Anfrage selbst bleibt
    // als Verlauf (Status Approved/Rejected) erhalten statt geloescht zu werden.
    public class ProjectAccessRequest
    {
        [Key]
        public int Id { get; set; }

        public int ProjectId { get; set; }
        [JsonIgnore]
        public Project? Project { get; set; }

        public string UserId { get; set; } = string.Empty;
        [JsonIgnore]
        public AppUser? User { get; set; }

        public ProjectRole RequestedRole { get; set; }
        public AccessRequestStatus Status { get; set; } = AccessRequestStatus.Pending;

        public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
        public DateTime? ResolvedAt { get; set; }

        public string? ResolvedByUserId { get; set; }
        [JsonIgnore]
        public AppUser? ResolvedByUser { get; set; }
    }
}
