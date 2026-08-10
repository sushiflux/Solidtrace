using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;
using Solidtrace.Backend.Services;
using System.Security.Claims;

namespace Solidtrace.Backend.Controllers
{
    // Verwaltet projektbezogene Zugriffsrechte (ProjectMembership) und die Anfragen dafuer
    // (ProjectAccessRequest). Getrennt von ProjectsController, weil es hier nicht um die
    // Revisionen selbst geht, sondern um "wer darf wie auf ein Projekt zugreifen".
    [ApiController]
    [Route("api/access")]
    [Authorize]
    public class AccessController : ControllerBase
    {
        private readonly SolidtraceDbContext _context;
        private readonly UserManager<AppUser> _userManager;
        private readonly AuditLogService _auditLog;

        public AccessController(SolidtraceDbContext context, UserManager<AppUser> userManager, AuditLogService auditLog)
        {
            _context = context;
            _userManager = userManager;
            _auditLog = auditLog;
        }

        private string CurrentUserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        private string CurrentUserName => User.FindFirstValue(ClaimTypes.Name) ?? "Unknown";
        private bool IsAdmin => User.IsInRole("Admin");

        private async Task<bool> IsOwnerOrAdminAsync(Project project)
        {
            if (IsAdmin) return true;
            return project.OwnerId == CurrentUserId;
        }

        // Nur fuer huebschere Audit-Log-Texte (Username statt roher Id) - faellt auf die Id
        // zurueck, falls kein UserManager verfuegbar ist oder der Lookup nichts findet, statt
        // die eigentliche Aktion zum Scheitern zu bringen.
        private async Task<string> ResolveUserNameAsync(string userId)
        {
            if (_userManager == null) return userId;
            var user = await _userManager.FindByIdAsync(userId);
            return user?.UserName ?? userId;
        }

        // Minimaler User-Picker fuer die Rechtevergabe: jeder Owner braucht eine Liste moeglicher
        // Empfaenger, hat aber (anders als Admin) keinen Zugriff auf UsersController. Bewusst nur
        // Id/UserName/FullName - keine Rollen, Sperrstatus o.ae.
        [HttpGet("users")]
        public async Task<IActionResult> GetUserPickList()
        {
            var users = await _userManager.Users
                .OrderBy(u => u.FullName)
                .Select(u => new { u.Id, u.UserName, u.FullName })
                .ToListAsync();
            return Ok(users);
        }

        [HttpGet("projects/{projectId}")]
        public async Task<IActionResult> GetProjectAccess(int projectId)
        {
            var project = await _context.Projects.FindAsync(projectId);
            if (project == null) return NotFound();
            if (!await IsOwnerOrAdminAsync(project)) return Forbid();

            var members = await _context.ProjectMemberships
                .Include(m => m.User)
                .Where(m => m.ProjectId == projectId)
                .OrderBy(m => m.User!.FullName)
                .Select(m => new
                {
                    m.UserId,
                    UserName = m.User!.UserName,
                    FullName = m.User!.FullName,
                    Role = m.Role.ToString()
                })
                .ToListAsync();

            var pendingRequests = await _context.ProjectAccessRequests
                .Include(r => r.User)
                .Where(r => r.ProjectId == projectId && r.Status == AccessRequestStatus.Pending)
                .OrderBy(r => r.RequestedAt)
                .Select(r => new
                {
                    r.Id,
                    r.UserId,
                    UserName = r.User!.UserName,
                    FullName = r.User!.FullName,
                    RequestedRole = r.RequestedRole.ToString(),
                    r.RequestedAt
                })
                .ToListAsync();

            return Ok(new { members, pendingRequests });
        }

        // Owner-Uebertragung ist bewusst Admin-exklusiv (nicht ueber IsOwnerOrAdminAsync): ein
        // Owner soll sich nicht versehentlich selbst aus seinem eigenen Projekt aussperren koennen.
        // Der neue Owner braucht danach keinen ProjectMembership-Eintrag mehr, der alte Owner
        // verliert seine Sonderrechte und muesste (wie jeder andere) neu freigeschaltet werden.
        [HttpPost("projects/{projectId}/owner")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> TransferOwnership(int projectId, [FromBody] TransferOwnershipRequest request)
        {
            var project = await _context.Projects.FindAsync(projectId);
            if (project == null) return NotFound();

            var newOwner = await _userManager.FindByIdAsync(request.UserId);
            if (newOwner == null) return BadRequest("Unbekannter Benutzer.");

            var previousOwnerId = project.OwnerId;
            project.OwnerId = request.UserId;

            var existingMembership = await _context.ProjectMemberships
                .FirstOrDefaultAsync(m => m.ProjectId == projectId && m.UserId == request.UserId);
            if (existingMembership != null)
                _context.ProjectMemberships.Remove(existingMembership);

            await _context.SaveChangesAsync();

            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "ProjectOwnerTransferred", "Project", project.Id.ToString(),
                $"Owner von Projekt \"{project.Name}\" auf \"{newOwner.UserName}\" übertragen (zuvor: {previousOwnerId}).");

            return Ok();
        }

        [HttpPost("projects/{projectId}/grant")]
        public async Task<IActionResult> GrantAccess(int projectId, [FromBody] GrantAccessRequest request)
        {
            var project = await _context.Projects.FindAsync(projectId);
            if (project == null) return NotFound();
            if (!await IsOwnerOrAdminAsync(project)) return Forbid();
            if (request.UserId == project.OwnerId) return BadRequest("Der Owner hat bereits volle Rechte auf dieses Projekt.");

            var grantedUser = await _userManager.FindByIdAsync(request.UserId);
            if (grantedUser == null) return BadRequest("Unbekannter Benutzer.");

            var existing = await _context.ProjectMemberships
                .FirstOrDefaultAsync(m => m.ProjectId == projectId && m.UserId == request.UserId);

            if (existing != null)
            {
                existing.Role = request.Role;
                existing.GrantedByUserId = CurrentUserId;
                existing.GrantedAt = DateTime.UtcNow;
            }
            else
            {
                _context.ProjectMemberships.Add(new ProjectMembership
                {
                    ProjectId = projectId,
                    UserId = request.UserId,
                    Role = request.Role,
                    GrantedByUserId = CurrentUserId
                });
            }

            await _context.SaveChangesAsync();

            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "ProjectAccessGranted", "Project", project.Id.ToString(),
                $"\"{grantedUser.UserName}\" hat {request.Role}-Zugriff auf Projekt \"{project.Name}\" erhalten.");

            return Ok();
        }

        [HttpDelete("projects/{projectId}/members/{userId}")]
        public async Task<IActionResult> RevokeAccess(int projectId, string userId)
        {
            var project = await _context.Projects.FindAsync(projectId);
            if (project == null) return NotFound();
            if (!await IsOwnerOrAdminAsync(project)) return Forbid();

            var existing = await _context.ProjectMemberships
                .FirstOrDefaultAsync(m => m.ProjectId == projectId && m.UserId == userId);
            if (existing == null) return NotFound();

            _context.ProjectMemberships.Remove(existing);
            await _context.SaveChangesAsync();

            var revokedUserName = await ResolveUserNameAsync(userId);
            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "ProjectAccessRevoked", "Project", project.Id.ToString(),
                $"Zugriff von \"{revokedUserName}\" auf Projekt \"{project.Name}\" entzogen.");

            return Ok();
        }

        [HttpPost("projects/{projectId}/request")]
        public async Task<IActionResult> RequestAccess(int projectId, [FromBody] RequestAccessRequest request)
        {
            var project = await _context.Projects.FindAsync(projectId);
            if (project == null) return NotFound();

            var userId = CurrentUserId;
            if (project.OwnerId == userId) return BadRequest("Du bist bereits Owner dieses Projekts.");

            var existingMembership = await _context.ProjectMemberships
                .FirstOrDefaultAsync(m => m.ProjectId == projectId && m.UserId == userId);
            if (existingMembership != null && existingMembership.Role >= request.Role)
                return BadRequest("Du hast bereits ausreichenden Zugriff auf dieses Projekt.");

            var alreadyPending = await _context.ProjectAccessRequests
                .AnyAsync(r => r.ProjectId == projectId && r.UserId == userId && r.Status == AccessRequestStatus.Pending);
            if (alreadyPending) return BadRequest("Du hast bereits eine offene Anfrage fuer dieses Projekt.");

            _context.ProjectAccessRequests.Add(new ProjectAccessRequest
            {
                ProjectId = projectId,
                UserId = userId,
                RequestedRole = request.Role
            });
            await _context.SaveChangesAsync();
            return Ok();
        }

        // Fuer die Benachrichtigungs-Glocke: Anfragen fuer Projekte, die der aktuelle User besitzt.
        // Admin sieht (analog zur Admin-Uebersichtsseite) alle offenen Anfragen im System.
        [HttpGet("requests/pending")]
        public async Task<IActionResult> GetPendingRequests()
        {
            var userId = CurrentUserId;
            var isAdmin = IsAdmin;

            var query = _context.ProjectAccessRequests
                .Include(r => r.Project)
                .Include(r => r.User)
                .Where(r => r.Status == AccessRequestStatus.Pending);

            if (!isAdmin)
                query = query.Where(r => r.Project!.OwnerId == userId);

            var result = await query
                .OrderBy(r => r.RequestedAt)
                .Select(r => new
                {
                    r.Id,
                    r.ProjectId,
                    ProjectName = r.Project!.Name,
                    r.UserId,
                    UserName = r.User!.UserName,
                    FullName = r.User!.FullName,
                    RequestedRole = r.RequestedRole.ToString(),
                    r.RequestedAt
                })
                .ToListAsync();

            return Ok(result);
        }

        [HttpGet("requests/pending/count")]
        public async Task<IActionResult> GetPendingRequestCount()
        {
            var userId = CurrentUserId;
            var isAdmin = IsAdmin;

            var query = _context.ProjectAccessRequests.Where(r => r.Status == AccessRequestStatus.Pending);
            if (!isAdmin)
                query = query.Where(r => r.Project!.OwnerId == userId);

            var count = await query.CountAsync();
            return Ok(new { count });
        }

        [HttpPost("requests/{requestId}/approve")]
        public async Task<IActionResult> ApproveRequest(int requestId)
        {
            var request = await _context.ProjectAccessRequests
                .Include(r => r.Project)
                .FirstOrDefaultAsync(r => r.Id == requestId);
            if (request == null) return NotFound();
            if (request.Status != AccessRequestStatus.Pending) return BadRequest("Diese Anfrage wurde bereits bearbeitet.");
            if (!await IsOwnerOrAdminAsync(request.Project!)) return Forbid();

            var existing = await _context.ProjectMemberships
                .FirstOrDefaultAsync(m => m.ProjectId == request.ProjectId && m.UserId == request.UserId);

            if (existing != null)
            {
                existing.Role = request.RequestedRole;
                existing.GrantedByUserId = CurrentUserId;
                existing.GrantedAt = DateTime.UtcNow;
            }
            else
            {
                _context.ProjectMemberships.Add(new ProjectMembership
                {
                    ProjectId = request.ProjectId,
                    UserId = request.UserId,
                    Role = request.RequestedRole,
                    GrantedByUserId = CurrentUserId
                });
            }

            request.Status = AccessRequestStatus.Approved;
            request.ResolvedAt = DateTime.UtcNow;
            request.ResolvedByUserId = CurrentUserId;

            await _context.SaveChangesAsync();

            var requestingUserName = await ResolveUserNameAsync(request.UserId);
            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "ProjectAccessRequestApproved", "Project", request.ProjectId.ToString(),
                $"Zugriffsanfrage von \"{requestingUserName}\" für Projekt \"{request.Project!.Name}\" ({request.RequestedRole}) genehmigt.");

            return Ok();
        }

        [HttpPost("requests/{requestId}/reject")]
        public async Task<IActionResult> RejectRequest(int requestId)
        {
            var request = await _context.ProjectAccessRequests
                .Include(r => r.Project)
                .FirstOrDefaultAsync(r => r.Id == requestId);
            if (request == null) return NotFound();
            if (request.Status != AccessRequestStatus.Pending) return BadRequest("Diese Anfrage wurde bereits bearbeitet.");
            if (!await IsOwnerOrAdminAsync(request.Project!)) return Forbid();

            request.Status = AccessRequestStatus.Rejected;
            request.ResolvedAt = DateTime.UtcNow;
            request.ResolvedByUserId = CurrentUserId;

            await _context.SaveChangesAsync();

            var requestingUserName = await ResolveUserNameAsync(request.UserId);
            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "ProjectAccessRequestRejected", "Project", request.ProjectId.ToString(),
                $"Zugriffsanfrage von \"{requestingUserName}\" für Projekt \"{request.Project!.Name}\" ({request.RequestedRole}) abgelehnt.");

            return Ok();
        }

        // Globale Matrix fuer die Admin-Uebersichtsseite: alle Projekte mit Owner und allen
        // vergebenen Mitgliedschaften, damit der Admin nicht jedes Projekt einzeln oeffnen muss.
        [HttpGet("admin/overview")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> GetAdminOverview()
        {
            var projects = await _context.Projects
                .Include(p => p.Owner)
                .Include(p => p.Memberships)
                .ThenInclude(m => m.User)
                .OrderBy(p => p.Name)
                .ToListAsync();

            var result = projects.Select(p => new
            {
                p.Id,
                p.Name,
                p.OwnerId,
                OwnerName = p.Owner?.FullName ?? "",
                Members = p.Memberships
                    .OrderBy(m => m.User?.FullName)
                    .Select(m => new
                    {
                        m.UserId,
                        UserName = m.User?.UserName ?? "",
                        FullName = m.User?.FullName ?? "",
                        Role = m.Role.ToString()
                    })
            });

            return Ok(result);
        }
    }

    public class GrantAccessRequest
    {
        public string UserId { get; set; } = string.Empty;
        public ProjectRole Role { get; set; }
    }

    public class TransferOwnershipRequest
    {
        public string UserId { get; set; } = string.Empty;
    }

    public class RequestAccessRequest
    {
        public ProjectRole Role { get; set; } = ProjectRole.Viewer;
    }
}
