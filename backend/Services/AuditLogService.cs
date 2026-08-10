using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;

namespace Solidtrace.Backend.Services
{
    // Duenner Wrapper um das Anlegen von AuditLogEntry-Zeilen, damit Controller nicht jedes Mal
    // das volle Objekt zusammenbauen muessen. Schreibt sofort (eigenes SaveChangesAsync), damit
    // ein Log-Eintrag auch dann erhalten bleibt, wenn der Rest der aufrufenden Methode spaeter
    // noch fehlschlaegt - der Log soll moeglichst nichts verpassen.
    public class AuditLogService
    {
        private readonly SolidtraceDbContext _context;

        public AuditLogService(SolidtraceDbContext context)
        {
            _context = context;
        }

        public async Task LogAsync(string userId, string userName, string action, string? entityType, string? entityId, string details)
        {
            _context.AuditLogEntries.Add(new AuditLogEntry
            {
                UserId = userId,
                UserName = userName,
                Action = action,
                EntityType = entityType,
                EntityId = entityId,
                Details = details
            });
            await _context.SaveChangesAsync();
        }
    }
}
