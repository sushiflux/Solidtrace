using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Fido2NetLib;
using Fido2NetLib.Objects;
using System.Text;
using System.Text.Json;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;

namespace Solidtrace.Backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly SignInManager<AppUser> _signInManager;
        private readonly UserManager<AppUser> _userManager;
        private readonly SolidtraceDbContext _context;

        public AuthController(SignInManager<AppUser> signInManager, UserManager<AppUser> userManager, SolidtraceDbContext context)
        {
            _signInManager = signInManager;
            _userManager = userManager;
            _context = context;
        }

        [HttpPost("login")]
        [EnableRateLimiting("LoginPolicy")]
        public async Task<IActionResult> Login([FromBody] LoginRequest request)
        {
            var user = await _userManager.FindByEmailAsync(request.Username) ?? await _userManager.FindByNameAsync(request.Username);
            if (user == null) return Unauthorized(new { message = "Invalid login attempt" });

            var result = await _signInManager.PasswordSignInAsync(user.UserName!, request.Password, isPersistent: true, lockoutOnFailure: true);

            if (result.Succeeded)
            {
                var roles = await _userManager.GetRolesAsync(user);
                return Ok(new { user.Email, user.UserName, user.FullName, Roles = roles, user.MustChangePassword, MustSetupMfa = await MustSetupMfaAsync(user) });
            }

            if (result.RequiresTwoFactor)
            {
                // Passwort war korrekt, aber der Nutzer hat TOTP aktiviert - SignInManager haelt
                // die Identitaet bereits ueber eine eigene (noch nicht voll authentifizierte)
                // Zwischen-Cookie fest, siehe GetTwoFactorAuthenticationUserAsync in VerifyTwoFactor.
                return Ok(new { requiresTwoFactor = true });
            }

            return Unauthorized(new { message = "Invalid login attempt" });
        }

        [HttpPost("2fa/verify")]
        [EnableRateLimiting("LoginPolicy")]
        public async Task<IActionResult> VerifyTwoFactor([FromBody] TwoFactorCodeRequest request)
        {
            var twoFactorUser = await _signInManager.GetTwoFactorAuthenticationUserAsync();
            if (twoFactorUser == null)
                return Unauthorized(new { message = "Keine ausstehende Zwei-Faktor-Anmeldung." });

            var code = request.Code.Replace(" ", string.Empty);
            var isRecoveryCode = code.Length > 6;

            var result = isRecoveryCode
                ? await _signInManager.TwoFactorRecoveryCodeSignInAsync(code)
                : await _signInManager.TwoFactorAuthenticatorSignInAsync(code, isPersistent: true, rememberClient: false);

            if (!result.Succeeded)
            {
                if (result.IsLockedOut) return Unauthorized(new { message = "Account gesperrt." });
                return Unauthorized(new { message = "Ungültiger Code." });
            }

            var roles = await _userManager.GetRolesAsync(twoFactorUser);
            return Ok(new { twoFactorUser.Email, twoFactorUser.UserName, twoFactorUser.FullName, Roles = roles, twoFactorUser.MustChangePassword, MustSetupMfa = await MustSetupMfaAsync(twoFactorUser) });
        }

        [HttpGet("2fa/status")]
        [Authorize]
        public async Task<IActionResult> GetTwoFactorStatus()
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();
            return Ok(new { enabled = user.TwoFactorEnabled });
        }

        [HttpPost("2fa/setup")]
        [Authorize]
        public async Task<IActionResult> SetupTwoFactor()
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            // Verwirft einen evtl. abgebrochenen vorherigen Setup-Versuch und startet sauber neu.
            await _userManager.ResetAuthenticatorKeyAsync(user);
            var unformattedKey = await _userManager.GetAuthenticatorKeyAsync(user);

            const string issuer = "Solidtrace";
            var accountName = user.UserName!; // Login-Name, nicht Rolle/Anzeigename
            var otpauthUri = $"otpauth://totp/{Uri.EscapeDataString(issuer)}:{Uri.EscapeDataString(accountName)}" +
                              $"?secret={unformattedKey}&issuer={Uri.EscapeDataString(issuer)}&digits=6";

            return Ok(new { secret = unformattedKey, otpauthUri });
        }

        [HttpPost("2fa/enable")]
        [Authorize]
        public async Task<IActionResult> EnableTwoFactor([FromBody] TwoFactorCodeRequest request)
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            var isValid = await _userManager.VerifyTwoFactorTokenAsync(user, TokenOptions.DefaultAuthenticatorProvider, request.Code);
            if (!isValid) return BadRequest(new { message = "Ungültiger Code." });

            await _userManager.SetTwoFactorEnabledAsync(user, true);
            var recoveryCodes = await _userManager.GenerateNewTwoFactorRecoveryCodesAsync(user, 8);

            return Ok(new { recoveryCodes });
        }

        [HttpPost("2fa/disable")]
        [Authorize]
        public async Task<IActionResult> DisableTwoFactor()
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            await _userManager.SetTwoFactorEnabledAsync(user, false);
            await _userManager.ResetAuthenticatorKeyAsync(user);

            return Ok();
        }

        // EnableTotp/EnableFido2 in den SystemSettings sind KEIN Freischalt-Schalter mehr (TOTP und
        // FIDO2 kann jeder User jederzeit freiwillig fuer sich selbst einrichten) - sie legen nur
        // noch fest, ob mindestens einer der beiden zweiten Faktoren fuer ALLE Nutzer PFLICHT ist.
        private async Task<bool> IsMfaMandatoryAsync()
        {
            var settings = await _context.SystemSettings.AsNoTracking().FirstOrDefaultAsync();
            return settings != null && (settings.EnableTotp || settings.EnableFido2);
        }

        // Ob dieser User trotz Pflicht noch KEINEN zweiten Faktor eingerichtet hat - wird vom
        // Frontend genutzt, um ihn (analog zu MustChangePassword) zur Einrichtung zu zwingen,
        // bevor er den Rest der App nutzen kann. Reicht irgendein eingerichteter Faktor (TOTP
        // oder FIDO2), ist die Pflicht erfuellt - der User muss nicht beide einrichten.
        private async Task<bool> MustSetupMfaAsync(AppUser user)
        {
            if (!await IsMfaMandatoryAsync()) return false;
            if (user.TwoFactorEnabled) return false;
            return !await _context.FidoCredentials.AnyAsync(c => c.UserId == user.Id);
        }

        // ===== FIDO2 / WebAuthn (Sicherheitsschluessel, Windows Hello, Touch ID, ...) =====
        // Der WebAuthn-User-Handle ist bewusst deterministisch aus AppUser.Id abgeleitet (UTF8-Bytes),
        // statt separat gespeichert - so kann er beim Login (bevor der Nutzer bekannt ist) direkt
        // zurueckgerechnet werden, um den Assertion-Callback zu pruefen.
        private static PublicKeyCredentialDescriptor ToDescriptor(FidoCredential c) => new(c.CredentialId);

        [HttpPost("fido2/register/options")]
        [Authorize]
        public async Task<IActionResult> Fido2RegisterOptions([FromServices] IFido2 fido2, [FromServices] IMemoryCache cache)
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            var existing = await _context.FidoCredentials.Where(c => c.UserId == user.Id).ToListAsync();

            var fidoUser = new Fido2User
            {
                Name = user.UserName!,
                Id = Encoding.UTF8.GetBytes(user.Id),
                DisplayName = user.FullName
            };

            var options = fido2.RequestNewCredential(new RequestNewCredentialParams
            {
                User = fidoUser,
                ExcludeCredentials = existing.Select(ToDescriptor).ToList(),
                AuthenticatorSelection = AuthenticatorSelection.Default,
                AttestationPreference = AttestationConveyancePreference.None,
                PubKeyCredParams = PubKeyCredParam.Defaults
            });

            cache.Set($"fido2-reg-{user.Id}", options.ToJson(), TimeSpan.FromMinutes(5));

            return Content(options.ToJson(), "application/json");
        }

        [HttpPost("fido2/register/complete")]
        [Authorize]
        public async Task<IActionResult> Fido2RegisterComplete(
            [FromBody] Fido2RegisterCompleteRequest request,
            [FromServices] IFido2 fido2,
            [FromServices] IMemoryCache cache)
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            if (!cache.TryGetValue($"fido2-reg-{user.Id}", out string? optionsJson) || optionsJson == null)
                return BadRequest(new { message = "Registrierung abgelaufen, bitte erneut starten." });

            var options = CredentialCreateOptions.FromJson(optionsJson);

            RegisteredPublicKeyCredential result;
            try
            {
                result = await fido2.MakeNewCredentialAsync(new MakeNewCredentialParams
                {
                    AttestationResponse = request.AttestationResponse,
                    OriginalOptions = options,
                    IsCredentialIdUniqueToUserCallback = async (p, ct) =>
                        !await _context.FidoCredentials.AnyAsync(c => c.CredentialId == p.CredentialId, ct)
                });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"Registrierung fehlgeschlagen: {ex.Message}" });
            }

            cache.Remove($"fido2-reg-{user.Id}");

            var credential = new FidoCredential
            {
                UserId = user.Id,
                Nickname = string.IsNullOrWhiteSpace(request.Nickname) ? "Sicherheitsschlüssel" : request.Nickname.Trim(),
                CredentialId = result.Id,
                PublicKey = result.PublicKey,
                SignCount = result.SignCount
            };
            _context.FidoCredentials.Add(credential);
            await _context.SaveChangesAsync();

            return Ok(new { id = credential.Id, nickname = credential.Nickname });
        }

        [HttpGet("fido2/credentials")]
        [Authorize]
        public async Task<IActionResult> GetFido2Credentials()
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            var creds = await _context.FidoCredentials
                .Where(c => c.UserId == user.Id)
                .OrderByDescending(c => c.CreatedAt)
                .Select(c => new { c.Id, c.Nickname, c.CreatedAt })
                .ToListAsync();

            return Ok(creds);
        }

        [HttpDelete("fido2/credentials/{id}")]
        [Authorize]
        public async Task<IActionResult> DeleteFido2Credential(int id)
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            var credential = await _context.FidoCredentials.FirstOrDefaultAsync(c => c.Id == id && c.UserId == user.Id);
            if (credential == null) return NotFound();

            _context.FidoCredentials.Remove(credential);
            await _context.SaveChangesAsync();
            return Ok();
        }

        [HttpPost("fido2/login/options")]
        [AllowAnonymous]
        [EnableRateLimiting("LoginPolicy")]
        public async Task<IActionResult> Fido2LoginOptions(
            [FromBody] Fido2LoginOptionsRequest request,
            [FromServices] IFido2 fido2,
            [FromServices] IMemoryCache cache)
        {
            var user = await _userManager.FindByEmailAsync(request.Username) ?? await _userManager.FindByNameAsync(request.Username);
            if (user == null) return Unauthorized(new { message = "Invalid login attempt" });

            var creds = await _context.FidoCredentials.Where(c => c.UserId == user.Id).ToListAsync();
            if (creds.Count == 0)
                return BadRequest(new { message = "Kein Sicherheitsschlüssel für dieses Konto registriert." });

            var options = fido2.GetAssertionOptions(new GetAssertionOptionsParams
            {
                AllowedCredentials = creds.Select(ToDescriptor).ToList(),
                UserVerification = UserVerificationRequirement.Preferred
            });

            var requestId = Guid.NewGuid().ToString("N");
            cache.Set($"fido2-login-{requestId}", (options.ToJson(), user.Id), TimeSpan.FromMinutes(5));

            using var doc = JsonDocument.Parse(options.ToJson());
            return Ok(new { requestId, options = doc.RootElement.Clone() });
        }

        [HttpPost("fido2/login/complete")]
        [AllowAnonymous]
        [EnableRateLimiting("LoginPolicy")]
        public async Task<IActionResult> Fido2LoginComplete(
            [FromBody] Fido2LoginCompleteRequest request,
            [FromServices] IFido2 fido2,
            [FromServices] IMemoryCache cache)
        {
            if (!cache.TryGetValue($"fido2-login-{request.RequestId}", out (string Json, string UserId) cached))
                return Unauthorized(new { message = "Anmeldung abgelaufen, bitte erneut versuchen." });

            cache.Remove($"fido2-login-{request.RequestId}");

            var options = AssertionOptions.FromJson(cached.Json);
            var rawId = request.AssertionResponse.RawId;

            var storedCred = await _context.FidoCredentials
                .FirstOrDefaultAsync(c => c.CredentialId == rawId && c.UserId == cached.UserId);
            if (storedCred == null)
                return Unauthorized(new { message = "Unbekannter Sicherheitsschlüssel." });

            VerifyAssertionResult result;
            try
            {
                result = await fido2.MakeAssertionAsync(new MakeAssertionParams
                {
                    AssertionResponse = request.AssertionResponse,
                    OriginalOptions = options,
                    StoredPublicKey = storedCred.PublicKey,
                    StoredSignatureCounter = storedCred.SignCount,
                    IsUserHandleOwnerOfCredentialIdCallback = (p, _) =>
                        Task.FromResult(Encoding.UTF8.GetString(p.UserHandle) == cached.UserId)
                });
            }
            catch (Exception ex)
            {
                return Unauthorized(new { message = $"Anmeldung fehlgeschlagen: {ex.Message}" });
            }

            storedCred.SignCount = result.SignCount;
            await _context.SaveChangesAsync();

            var user = await _userManager.FindByIdAsync(cached.UserId);
            if (user == null) return Unauthorized();

            await _signInManager.SignInAsync(user, isPersistent: true);

            var roles = await _userManager.GetRolesAsync(user);
            return Ok(new { user.Email, user.UserName, user.FullName, Roles = roles, user.MustChangePassword, MustSetupMfa = await MustSetupMfaAsync(user) });
        }

        [HttpPost("logout")]
        public async Task<IActionResult> Logout()
        {
            await _signInManager.SignOutAsync();
            return Ok();
        }

        [HttpGet("me")]
        public async Task<IActionResult> GetCurrentUser()
        {
            if (User.Identity?.IsAuthenticated != true) return Content("null", "application/json");
            
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Content("null", "application/json");

            var roles = await _userManager.GetRolesAsync(user);
            return Ok(new { user.UserName, user.FullName, Roles = roles, user.MustChangePassword, MustSetupMfa = await MustSetupMfaAsync(user) });
        }

        [HttpPost("change-password")]
        [Authorize]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
        {
            var user = await _userManager.GetUserAsync(User);
            if (user == null) return Unauthorized();

            var result = await _userManager.ChangePasswordAsync(user, request.OldPassword, request.NewPassword);
            if (!result.Succeeded) return BadRequest(new { message = "Failed to change password." });

            if (user.MustChangePassword)
            {
                user.MustChangePassword = false;
                await _userManager.UpdateAsync(user);
            }

            return Ok();
        }

        [HttpGet("csrf")]
        public IActionResult GetCsrfToken([FromServices] IAntiforgery antiforgery)
        {
            var tokens = antiforgery.GetAndStoreTokens(HttpContext);
            return Ok(new { token = tokens.RequestToken });
        }
    }

    public class LoginRequest
    {
        public string Username { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
    }

    public class ChangePasswordRequest
    {
        public string OldPassword { get; set; } = string.Empty;
        public string NewPassword { get; set; } = string.Empty;
    }

    public class TwoFactorCodeRequest
    {
        public string Code { get; set; } = string.Empty;
    }

    public class Fido2RegisterCompleteRequest
    {
        public AuthenticatorAttestationRawResponse AttestationResponse { get; set; } = null!;
        public string Nickname { get; set; } = string.Empty;
    }

    public class Fido2LoginOptionsRequest
    {
        public string Username { get; set; } = string.Empty;
    }

    public class Fido2LoginCompleteRequest
    {
        public string RequestId { get; set; } = string.Empty;
        public AuthenticatorAssertionRawResponse AssertionResponse { get; set; } = null!;
    }
}
