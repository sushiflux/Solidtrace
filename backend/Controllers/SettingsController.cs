using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Services;
using System.Security.Claims;

namespace Solidtrace.Backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = "Admin")]
    public class SettingsController : ControllerBase
    {
        private readonly SolidtraceDbContext _context;
        private readonly LdapService _ldapService;
        private readonly AuditLogService _auditLog;

        public SettingsController(SolidtraceDbContext context, LdapService ldapService, AuditLogService auditLog)
        {
            _context = context;
            _ldapService = ldapService;
            _auditLog = auditLog;
        }

        private string CurrentUserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        private string CurrentUserName => User.FindFirstValue(ClaimTypes.Name) ?? "Unknown";

        [HttpGet]
        public async Task<IActionResult> GetSettings()
        {
            var settings = await _context.SystemSettings.AsNoTracking().FirstOrDefaultAsync();
            return Ok(new
            {
                passwordMinLength = settings?.PasswordMinLength ?? 1,
                passwordRequireDigit = settings?.PasswordRequireDigit ?? false,
                passwordRequireUppercase = settings?.PasswordRequireUppercase ?? false,
                passwordRequireLowercase = settings?.PasswordRequireLowercase ?? false,
                passwordRequireSpecialChar = settings?.PasswordRequireSpecialChar ?? false,
                enableTotp = settings?.EnableTotp ?? false,
                enableFido2 = settings?.EnableFido2 ?? false
            });
        }

        [HttpPut]
        public async Task<IActionResult> UpdateSettings([FromBody] UpdateSettingsRequest request)
        {
            if (request.PasswordMinLength < 1 || request.PasswordMinLength > 128)
                return BadRequest(new { message = "Mindestlänge muss zwischen 1 und 128 liegen." });

            var settings = await _context.SystemSettings.FirstOrDefaultAsync();
            if (settings == null) return NotFound();

            settings.PasswordMinLength = request.PasswordMinLength;
            settings.PasswordRequireDigit = request.PasswordRequireDigit;
            settings.PasswordRequireUppercase = request.PasswordRequireUppercase;
            settings.PasswordRequireLowercase = request.PasswordRequireLowercase;
            settings.PasswordRequireSpecialChar = request.PasswordRequireSpecialChar;
            settings.EnableTotp = request.EnableTotp;
            settings.EnableFido2 = request.EnableFido2;
            await _context.SaveChangesAsync();

            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "SystemSettingsChanged", "SystemSettings", null,
                $"Passwort-Richtlinie/MFA-Pflicht geändert (Mindestlänge {settings.PasswordMinLength}, TOTP-Pflicht: {(settings.EnableTotp ? "an" : "aus")}, FIDO2-Pflicht: {(settings.EnableFido2 ? "an" : "aus")}).");

            return Ok(new
            {
                passwordMinLength = settings.PasswordMinLength,
                passwordRequireDigit = settings.PasswordRequireDigit,
                passwordRequireUppercase = settings.PasswordRequireUppercase,
                passwordRequireLowercase = settings.PasswordRequireLowercase,
                passwordRequireSpecialChar = settings.PasswordRequireSpecialChar,
                enableTotp = settings.EnableTotp,
                enableFido2 = settings.EnableFido2
            });
        }

        [HttpGet("ldap")]
        public async Task<IActionResult> GetLdapSettings()
        {
            var settings = await _context.SystemSettings.AsNoTracking().FirstOrDefaultAsync();
            return Ok(new
            {
                enabled = settings?.LdapEnabled ?? false,
                host = settings?.LdapHost ?? string.Empty,
                port = settings?.LdapPort ?? 389,
                useSsl = settings?.LdapUseSsl ?? false,
                useStartTls = settings?.LdapUseStartTls ?? false,
                bindDn = settings?.LdapBindDn ?? string.Empty,
                // Das Passwort selbst wird nie zurueckgegeben - nur ob eines hinterlegt ist, damit
                // das Frontend das Feld leer lassen kann, ohne ein bestehendes Passwort zu loeschen.
                isPasswordSet = !string.IsNullOrEmpty(settings?.LdapBindPasswordEncrypted),
                baseDn = settings?.LdapBaseDn ?? string.Empty
            });
        }

        [HttpPut("ldap")]
        public async Task<IActionResult> UpdateLdapSettings([FromBody] UpdateLdapSettingsRequest request)
        {
            var settings = await _context.SystemSettings.FirstOrDefaultAsync();
            if (settings == null) return NotFound();

            settings.LdapEnabled = request.Enabled;
            settings.LdapHost = request.Host?.Trim() ?? string.Empty;
            settings.LdapPort = request.Port;
            settings.LdapUseSsl = request.UseSsl;
            settings.LdapUseStartTls = request.UseStartTls;
            settings.LdapBindDn = request.BindDn?.Trim() ?? string.Empty;
            settings.LdapBaseDn = request.BaseDn?.Trim() ?? string.Empty;

            // Leeres Passwortfeld heisst "unveraendert lassen", nicht "Passwort loeschen" - sonst
            // muesste man bei jeder Aenderung von z.B. nur dem Host das Passwort neu eintippen.
            if (!string.IsNullOrEmpty(request.BindPassword))
                settings.LdapBindPasswordEncrypted = _ldapService.Encrypt(request.BindPassword);

            await _context.SaveChangesAsync();

            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "LdapSettingsChanged", "SystemSettings", null,
                $"LDAP-Einstellungen geändert (Host: {settings.LdapHost}:{settings.LdapPort}, aktiviert: {(settings.LdapEnabled ? "ja" : "nein")}).");

            return Ok();
        }

        [HttpPost("ldap/test")]
        public async Task<IActionResult> TestLdapConnection([FromBody] TestLdapConnectionRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Host))
                return BadRequest(new { message = "Host ist erforderlich." });

            var password = request.BindPassword;
            if (string.IsNullOrEmpty(password))
            {
                // Kein Passwort mitgeschickt (Feld im Frontend leer gelassen) - das bereits
                // gespeicherte, verschluesselte Passwort fuer den Test verwenden.
                var settings = await _context.SystemSettings.AsNoTracking().FirstOrDefaultAsync();
                if (!string.IsNullOrEmpty(settings?.LdapBindPasswordEncrypted))
                    password = _ldapService.Decrypt(settings.LdapBindPasswordEncrypted);
            }

            var result = await _ldapService.TestConnectionAsync(new LdapConnectionParams(
                request.Host.Trim(),
                request.Port,
                request.UseSsl,
                request.UseStartTls,
                request.BindDn?.Trim() ?? string.Empty,
                password ?? string.Empty,
                request.BaseDn?.Trim() ?? string.Empty
            ));

            return Ok(new
            {
                success = result.Success,
                message = result.Message,
                entries = result.Entries.Select(e => new { e.Dn, e.DisplayName })
            });
        }

        // Oeffentlich (auch fuer nicht eingeloggte Nutzer auf der Login-Seite und fuer alle
        // Rollen in Konto-Sicherheit) - absichtlich ohne die Passwort-Policy, die bleibt admin-only.
        [HttpGet("auth-methods")]
        [AllowAnonymous]
        public async Task<IActionResult> GetAuthMethods()
        {
            var settings = await _context.SystemSettings.AsNoTracking().FirstOrDefaultAsync();
            return Ok(new
            {
                enableTotp = settings?.EnableTotp ?? false,
                enableFido2 = settings?.EnableFido2 ?? false
            });
        }
    }

    public class UpdateLdapSettingsRequest
    {
        public bool Enabled { get; set; }
        public string Host { get; set; } = string.Empty;
        public int Port { get; set; } = 389;
        public bool UseSsl { get; set; }
        public bool UseStartTls { get; set; }
        public string BindDn { get; set; } = string.Empty;
        public string? BindPassword { get; set; }
        public string BaseDn { get; set; } = string.Empty;
    }

    public class TestLdapConnectionRequest
    {
        public string Host { get; set; } = string.Empty;
        public int Port { get; set; } = 389;
        public bool UseSsl { get; set; }
        public bool UseStartTls { get; set; }
        public string BindDn { get; set; } = string.Empty;
        public string? BindPassword { get; set; }
        public string BaseDn { get; set; } = string.Empty;
    }

    public class UpdateSettingsRequest
    {
        public int PasswordMinLength { get; set; }
        public bool PasswordRequireDigit { get; set; }
        public bool PasswordRequireUppercase { get; set; }
        public bool PasswordRequireLowercase { get; set; }
        public bool PasswordRequireSpecialChar { get; set; }
        public bool EnableTotp { get; set; }
        public bool EnableFido2 { get; set; }
    }
}
