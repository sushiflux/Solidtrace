using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;

namespace Solidtrace.Backend.Security
{
    // IdentityOptions.Password.* wird nur einmal beim App-Start gelesen und kann danach nicht
    // mehr live umgeschaltet werden. Damit Admins die Passwort-Komplexitaet zur Laufzeit per UI
    // umschalten koennen (siehe SettingsController), pruefen wir das hier pro Login-/Create-Aufruf
    // gegen die aktuelle DB-Einstellung, statt uns auf die statische Konfiguration zu verlassen.
    public class DynamicPasswordComplexityValidator : IPasswordValidator<AppUser>
    {
        private readonly SolidtraceDbContext _context;

        public DynamicPasswordComplexityValidator(SolidtraceDbContext context)
        {
            _context = context;
        }

        public async Task<IdentityResult> ValidateAsync(UserManager<AppUser> manager, AppUser user, string? password)
        {
            var settings = await _context.SystemSettings.AsNoTracking().FirstOrDefaultAsync();
            if (settings == null)
            {
                return IdentityResult.Success;
            }

            var errors = new List<IdentityError>();
            password ??= string.Empty;

            if (password.Length < settings.PasswordMinLength)
                errors.Add(new IdentityError { Code = "PasswordTooShort", Description = $"Passwords must be at least {settings.PasswordMinLength} characters." });
            if (settings.PasswordRequireDigit && !password.Any(char.IsDigit))
                errors.Add(new IdentityError { Code = "PasswordRequiresDigit", Description = "Passwords must have at least one digit ('0'-'9')." });
            if (settings.PasswordRequireUppercase && !password.Any(char.IsUpper))
                errors.Add(new IdentityError { Code = "PasswordRequiresUpper", Description = "Passwords must have at least one uppercase ('A'-'Z')." });
            if (settings.PasswordRequireLowercase && !password.Any(char.IsLower))
                errors.Add(new IdentityError { Code = "PasswordRequiresLower", Description = "Passwords must have at least one lowercase ('a'-'z')." });
            if (settings.PasswordRequireSpecialChar && password.All(char.IsLetterOrDigit))
                errors.Add(new IdentityError { Code = "PasswordRequiresNonAlphanumeric", Description = "Passwords must have at least one non alphanumeric character." });

            return errors.Count == 0 ? IdentityResult.Success : IdentityResult.Failed(errors.ToArray());
        }
    }
}
