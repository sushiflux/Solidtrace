using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Data;

namespace Solidtrace.Backend.Controllers
{
    [ApiController]
    [Route("api/audit-log")]
    [Authorize(Roles = "Admin")]
    public class AuditLogController : ControllerBase
    {
        private readonly SolidtraceDbContext _context;

        public AuditLogController(SolidtraceDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetAuditLog([FromQuery] int take = 200)
        {
            take = Math.Clamp(take, 1, 1000);

            var entries = await _context.AuditLogEntries
                .AsNoTracking()
                .OrderByDescending(e => e.Timestamp)
                .Take(take)
                .Select(e => new
                {
                    e.Id,
                    e.Timestamp,
                    e.UserId,
                    e.UserName,
                    e.Action,
                    e.EntityType,
                    e.EntityId,
                    e.Details
                })
                .ToListAsync();

            return Ok(entries);
        }
    }
}
