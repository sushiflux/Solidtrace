using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    public class Project
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        // Wer das Projekt angelegt hat - hat implizit volle Rechte (lesen, schreiben,
        // Zugriff fuer andere User verwalten), unabhaengig von ProjectMembership-Eintraegen.
        public string OwnerId { get; set; } = string.Empty;
        [JsonIgnore]
        public AppUser? Owner { get; set; }

        // Deaktivierte Projekte verschwinden aus der Standard-Projektliste/-Suche (siehe
        // ProjectsController.GetProjects), bleiben aber inhaltlich unangetastet - wer bereits
        // direkten Zugriff hat, kann ueber die URL weiterhin darauf zugreifen. Nur Owner/Admin
        // koennen den Status aendern (ProjectsController.SetProjectActive).
        public bool IsActive { get; set; } = true;

        public ICollection<Revision> Revisions { get; set; } = new List<Revision>();
        [JsonIgnore]
        public ICollection<ProjectMembership> Memberships { get; set; } = new List<ProjectMembership>();
        [JsonIgnore]
        public ICollection<ProjectAccessRequest> AccessRequests { get; set; } = new List<ProjectAccessRequest>();
    }
}
