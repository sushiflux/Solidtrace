using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Revi.Backend.Data;
using Revi.Backend.Models;
using System.Security.Claims;

namespace Revi.Backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class ProjectsController : ControllerBase
    {
        private readonly ReviDbContext _context;

        public ProjectsController(ReviDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetProjects()
        {
            var projects = await _context.Projects
                .Select(p => new
                {
                    p.Id,
                    p.Name,
                    p.Description,
                    p.CreatedAt,
                    RevisionCount = p.Revisions.Count(r => !r.IsHistorized)
                })
                .ToListAsync();
            return Ok(projects);
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Editor")]
        public async Task<IActionResult> CreateProject([FromBody] Project project)
        {
            _context.Projects.Add(project);
            await _context.SaveChangesAsync();
            return Ok(project);
        }

        [HttpGet("{id}/revisions")]
        public async Task<IActionResult> GetRevisions(int id)
        {
            var revisions = await _context.Revisions
                .Include(r => r.Entries)
                .ThenInclude(e => e.Media)
                .Where(r => r.ProjectId == id && !r.IsHistorized)
                .OrderByDescending(r => r.Timestamp)
                .ToListAsync();
            return Ok(revisions);
        }

        [HttpGet("{id}/revisions/history")]
        [Authorize(Roles = "Admin,Auditor")]
        public async Task<IActionResult> GetFullHistory(int id)
        {
            var revisions = await _context.Revisions
                .Include(r => r.Entries)
                .ThenInclude(e => e.Media)
                .Where(r => r.ProjectId == id)
                .OrderByDescending(r => r.Id)
                .ToListAsync();
            return Ok(revisions);
        }

        [HttpPost("{id}/revisions")]
        [Authorize(Roles = "Admin,Editor")]
        public async Task<IActionResult> CreateRevision(int id, [FromBody] RevisionRequest request)
        {
            var project = await _context.Projects.FindAsync(id);
            if (project == null) return NotFound("Project not found.");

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
                Entries = request.Entries.Select(e => new RevisionEntry
                {
                    Badge = e.Badge,
                    Text = e.Text,
                    Media = e.Media.Select(m => new RevisionMedia
                    {
                        FileName = m.FileName,
                        FilePath = m.FilePath,
                        MediaType = m.MediaType
                    }).ToList()
                }).ToList()
            };

            _context.Revisions.Add(newRevision);
            await _context.SaveChangesAsync();

            return Ok(newRevision);
        }
    }

    public class RevisionRequest
    {
        public string OldValue { get; set; } = string.Empty;
        public string NewValue { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
        public string DeviceOrIP { get; set; } = string.Empty;
        public string ApprovedBy { get; set; } = string.Empty;
        public List<RevisionEntryRequest> Entries { get; set; } = new();
    }

    public class RevisionEntryRequest
    {
        public string Badge { get; set; } = string.Empty;
        public string Text { get; set; } = string.Empty;
        public List<RevisionMediaRequest> Media { get; set; } = new();
    }

    public class RevisionMediaRequest
    {
        public string FileName { get; set; } = string.Empty;
        public string FilePath { get; set; } = string.Empty;
        public string MediaType { get; set; } = string.Empty;
    }
}
