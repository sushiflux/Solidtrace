using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;
using Solidtrace.Backend.Services;
using System.Security.Claims;

namespace Solidtrace.Backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class ProjectsController : ControllerBase
    {
        private readonly SolidtraceDbContext _context;
        private readonly AuditLogService _auditLog;

        public ProjectsController(SolidtraceDbContext context, AuditLogService auditLog)
        {
            _context = context;
            _auditLog = auditLog;
        }

        private string CurrentUserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        private string CurrentUserName => User.FindFirstValue(ClaimTypes.Name) ?? "Unknown";
        private bool IsAdmin => User.IsInRole("Admin");

        private record ProjectAccessInfo(Project Project, bool IsOwner, bool CanRead, bool CanWrite);

        // Zentrale Zugriffspruefung: Owner und Admin duerfen immer alles auf einem Projekt,
        // alle anderen nur ueber einen passenden ProjectMembership-Eintrag (Viewer=lesen,
        // Editor=lesen+schreiben). Ohne Eintrag: gar kein Zugriff, nicht einmal lesen.
        private async Task<ProjectAccessInfo?> GetAccessAsync(int projectId)
        {
            var project = await _context.Projects
                .Include(p => p.Memberships)
                .FirstOrDefaultAsync(p => p.Id == projectId);
            if (project == null) return null;

            var userId = CurrentUserId;
            var isOwner = project.OwnerId == userId;
            var membership = project.Memberships.FirstOrDefault(m => m.UserId == userId);

            var canRead = IsAdmin || isOwner || membership != null;
            var canWrite = IsAdmin || isOwner || membership?.Role == ProjectRole.Editor;

            return new ProjectAccessInfo(project, isOwner, canRead, canWrite);
        }

        [HttpGet]
        public async Task<IActionResult> GetProjects([FromQuery] bool includeInactive = false)
        {
            var userId = CurrentUserId;
            var isAdmin = IsAdmin;

            // Bewusst ALLE aktiven Projekte zurueckgeben (nicht nur die mit Zugriff): sonst
            // koennte ein User ein Projekt, auf das er (noch) keinen Zugriff hat, gar nicht erst
            // entdecken und folglich auch nicht danach fragen. Inhalte (Revisionen) bleiben
            // trotzdem hinter GetAccessAsync/CanRead verriegelt - hier sieht man nur Name/Owner/
            // Anzahl. Deaktivierte Projekte sind davon ausgenommen: die sollen nicht mehr
            // auffindbar sein - ausser fuer den eigenen Owner bzw. Admin (per includeInactive),
            // damit sie ueberhaupt noch reaktiviert werden koennen.
            var projects = await _context.Projects
                .Include(p => p.Owner)
                .Include(p => p.Memberships)
                .Include(p => p.Revisions)
                .ToListAsync();

            var result = projects
                .Where(p => p.IsActive || (includeInactive && (isAdmin || p.OwnerId == userId)))
                .Select(p =>
                {
                    var isOwner = p.OwnerId == userId;
                    var membership = p.Memberships.FirstOrDefault(m => m.UserId == userId);
                    return new
                    {
                        p.Id,
                        p.Name,
                        p.Description,
                        p.CreatedAt,
                        p.IsActive,
                        RevisionCount = p.Revisions.Count,
                        p.OwnerId,
                        OwnerName = p.Owner?.FullName ?? "",
                        MyRole = isOwner ? "Owner" : membership?.Role.ToString(),
                        HasAccess = isAdmin || isOwner || membership != null
                    };
                });

            return Ok(result);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetProject(int id)
        {
            var project = await _context.Projects
                .Include(p => p.Owner)
                .Include(p => p.Memberships)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (project == null) return NotFound();

            var userId = CurrentUserId;
            var isOwner = project.OwnerId == userId;
            var membership = project.Memberships.FirstOrDefault(m => m.UserId == userId);
            var hasPendingRequest = await _context.ProjectAccessRequests
                .AnyAsync(r => r.ProjectId == id && r.UserId == userId && r.Status == AccessRequestStatus.Pending);

            return Ok(new
            {
                project.Id,
                project.Name,
                project.Description,
                project.CreatedAt,
                project.IsActive,
                project.OwnerId,
                OwnerName = project.Owner?.FullName ?? "",
                IsOwner = isOwner,
                CanRead = IsAdmin || isOwner || membership != null,
                CanWrite = IsAdmin || isOwner || membership?.Role == ProjectRole.Editor,
                MyRole = isOwner ? "Owner" : membership?.Role.ToString(),
                HasPendingRequest = hasPendingRequest
            });
        }

        [HttpPut("{id}/active")]
        public async Task<IActionResult> SetProjectActive(int id, [FromBody] SetProjectActiveRequest request)
        {
            var project = await _context.Projects.FindAsync(id);
            if (project == null) return NotFound();

            // Bewusst NICHT ueber CanWrite (das wuerde auch projektbezogene Editoren einschliessen)
            // - Deaktivieren ist eine strukturelle Entscheidung, die laut Anforderung nur dem
            // Owner selbst oder einem Admin zustehen soll.
            var isOwner = project.OwnerId == CurrentUserId;
            if (!IsAdmin && !isOwner) return Forbid();

            project.IsActive = request.IsActive;
            await _context.SaveChangesAsync();

            await _auditLog.LogAsync(CurrentUserId, CurrentUserName,
                request.IsActive ? "ProjectActivated" : "ProjectDeactivated",
                "Project", project.Id.ToString(),
                $"Projekt \"{project.Name}\" {(request.IsActive ? "reaktiviert" : "deaktiviert")}.");

            return Ok(new { project.Id, project.IsActive });
        }

        [HttpPost]
        public async Task<IActionResult> CreateProject([FromBody] CreateProjectRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Name))
                return BadRequest("Name is required.");

            var project = new Project
            {
                Name = request.Name.Trim(),
                Description = request.Description?.Trim() ?? string.Empty,
                OwnerId = CurrentUserId
            };

            _context.Projects.Add(project);
            await _context.SaveChangesAsync();
            return Ok(project);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateProjectName(int id, [FromBody] UpdateProjectNameRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Name))
                return BadRequest("Name is required.");

            var access = await GetAccessAsync(id);
            if (access == null) return NotFound("Project not found.");
            if (!access.CanWrite) return Forbid();

            access.Project.Name = request.Name.Trim();
            await _context.SaveChangesAsync();
            return Ok(access.Project);
        }

        [HttpGet("{id}/revisions")]
        public async Task<IActionResult> GetRevisions(int id)
        {
            var access = await GetAccessAsync(id);
            if (access == null) return NotFound();
            if (!access.CanRead) return Forbid();

            var all = await VerifyProjectChainAsync(id);
            var revisions = all
                .Where(r => !r.IsHistorized)
                .OrderByDescending(r => r.Timestamp)
                .ToList();
            return Ok(revisions);
        }

        [HttpGet("{id}/revisions/history")]
        public async Task<IActionResult> GetFullHistory(int id)
        {
            var access = await GetAccessAsync(id);
            if (access == null) return NotFound();
            if (!access.CanRead) return Forbid();

            var all = await VerifyProjectChainAsync(id);
            var revisions = all
                .OrderByDescending(r => r.Id)
                .ToList();
            return Ok(revisions);
        }

        // Laedt alle Revisionen eines Projekts (inkl. historisierter, denn die Verkettung
        // umfasst alle jemals angelegten Revisionen) und setzt pro Revision IsValid: true nur,
        // wenn sowohl der eigene Inhalt (inkl. Entries/Media) als auch die Verkettung zur
        // vorherigen Revision noch zu den gespeicherten Hashes passen. So wird eine Manipulation
        // direkt in der Datenbank (am EF-Schutz vorbei) beim naechsten Abruf sichtbar, statt
        // unbemerkt zu bleiben.
        private async Task<List<Revision>> VerifyProjectChainAsync(int projectId)
        {
            var all = await _context.Revisions
                .Include(r => r.Entries)
                .ThenInclude(e => e.Media)
                .Where(r => r.ProjectId == projectId)
                .OrderBy(r => r.Id)
                .ToListAsync();

            var expectedPreviousHash = "GENESIS_HASH";
            foreach (var rev in all)
            {
                var contentValid = rev.CurrentHash == rev.ComputeHash();
                var linkValid = rev.PreviousHash == expectedPreviousHash;
                rev.IsValid = contentValid && linkValid;

                // Fuer die naechste Verkettungspruefung zaehlt der tatsaechlich gespeicherte Hash,
                // damit ein einzelner Bruch gezielt genau die betroffene Revision markiert statt
                // faelschlich die ganze restliche Historie mit einzureissen.
                expectedPreviousHash = rev.CurrentHash;
            }

            return all;
        }

        [HttpPost("{id}/revisions")]
        public async Task<IActionResult> CreateRevision(int id, [FromBody] RevisionRequest request)
        {
            var access = await GetAccessAsync(id);
            if (access == null) return NotFound("Project not found.");
            if (!access.CanWrite) return Forbid();

            // Falls "Ersetzen" genutzt wurde: sicherstellen, dass die referenzierte Revision
            // tatsaechlich zu diesem Projekt gehoert - sonst liesse sich ueber die ID ein Verweis
            // in ein fremdes Projekt faelschen.
            if (request.ReplacesRevisionId.HasValue)
            {
                var replacesExists = await _context.Revisions
                    .AnyAsync(r => r.Id == request.ReplacesRevisionId.Value && r.ProjectId == id);
                if (!replacesExists) return BadRequest("Die zu ersetzende Revision wurde in diesem Projekt nicht gefunden.");
            }

            var lastRevision = await _context.Revisions
                .Where(r => r.ProjectId == id && !r.IsHistorized)
                .OrderByDescending(r => r.Id)
                .FirstOrDefaultAsync();

            string nextVersion = "1.0";

            if (lastRevision != null)
            {
                lastRevision.IsHistorized = true;
                _context.Revisions.Update(lastRevision);
                
                if (decimal.TryParse(lastRevision.Version, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var currentVersion))
                {
                    nextVersion = (currentVersion + 0.1m).ToString("0.0", System.Globalization.CultureInfo.InvariantCulture);
                }
            }

            var username = User.FindFirstValue(ClaimTypes.Name) ?? "Unknown";

            var entries = new List<RevisionEntry>();
            foreach (var e in request.Entries)
            {
                var media = new List<RevisionMedia>();
                foreach (var m in e.Media)
                {
                    media.Add(await ResolveMediaAsync(m));
                }
                entries.Add(new RevisionEntry
                {
                    Badge = e.Badge,
                    Text = e.Text,
                    IsRemoved = e.IsRemoved,
                    Media = media
                });
            }

            var newRevision = new Revision
            {
                ProjectId = id,
                OldValue = request.OldValue,
                NewValue = request.NewValue,
                Reason = request.Reason,
                DeviceOrIP = request.DeviceOrIP,
                ApprovedBy = request.ApprovedBy,
                ExecutedBy = username,
                Timestamp = DateTime.UtcNow,
                IsHistorized = false,
                Version = nextVersion,
                ReplacesRevisionId = request.ReplacesRevisionId,
                Entries = entries
            };

            _context.Revisions.Add(newRevision);
            await _context.SaveChangesAsync();

            return Ok(newRevision);
        }

        // Wandelt einen hochgeladenen Blob (siehe MediaController.Upload) in ein unveraenderliches
        // RevisionMedia um: Bytes werden kopiert, der Staging-Eintrag danach entfernt (er wird nie
        // wieder gebraucht, sobald er einer Revision zugeordnet ist). BlobId wird bewusst vom
        // urspruenglichen Blob uebernommen, damit der schon im Frontend bekannte Download-Link
        // stabil bleibt. Ohne gueltigen/gefundenen Blob (z.B. Upload nie erfolgt oder verfallen)
        // entsteht ein leerer Platzhalter statt eines Fehlers, damit die restliche Revision trotzdem
        // gespeichert werden kann.
        private async Task<RevisionMedia> ResolveMediaAsync(RevisionMediaRequest m)
        {
            if (Guid.TryParse(m.FilePath, out var blobId))
            {
                var blob = await _context.MediaBlobs.FirstOrDefaultAsync(b => b.Id == blobId);
                if (blob != null)
                {
                    var revisionMedia = new RevisionMedia
                    {
                        FileName = blob.FileName,
                        MediaType = blob.MediaType,
                        ContentType = blob.ContentType,
                        Data = blob.Data,
                        BlobId = blob.Id,
                        FilePath = $"/api/media/revision-media/{blob.Id}"
                    };
                    _context.MediaBlobs.Remove(blob);
                    return revisionMedia;
                }
            }

            return new RevisionMedia { FileName = m.FileName, MediaType = m.MediaType, FilePath = string.Empty };
        }
    }

    public class CreateProjectRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? Description { get; set; }
    }

    public class UpdateProjectNameRequest
    {
        public string Name { get; set; } = string.Empty;
    }

    public class SetProjectActiveRequest
    {
        public bool IsActive { get; set; }
    }

    public class RevisionRequest
    {
        public string OldValue { get; set; } = string.Empty;
        public string NewValue { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
        public string DeviceOrIP { get; set; } = string.Empty;
        public string ApprovedBy { get; set; } = string.Empty;
        public List<RevisionEntryRequest> Entries { get; set; } = new();
        public int? ReplacesRevisionId { get; set; }
    }

    public class RevisionEntryRequest
    {
        public string Badge { get; set; } = string.Empty;
        public string Text { get; set; } = string.Empty;
        public bool IsRemoved { get; set; } = false;
        public List<RevisionMediaRequest> Media { get; set; } = new();
    }

    public class RevisionMediaRequest
    {
        public string FileName { get; set; } = string.Empty;
        public string FilePath { get; set; } = string.Empty;
        public string MediaType { get; set; } = string.Empty;
    }
}
