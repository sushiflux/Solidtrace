using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Models;
using Solidtrace.Backend.Services;
using System.Security.Claims;

namespace Solidtrace.Backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = "Admin")]
    public class UsersController : ControllerBase
    {
        private readonly UserManager<AppUser> _userManager;
        private readonly AuditLogService _auditLog;

        public UsersController(UserManager<AppUser> userManager, AuditLogService auditLog)
        {
            _userManager = userManager;
            _auditLog = auditLog;
        }

        private string CurrentUserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        private string CurrentUserName => User.FindFirstValue(ClaimTypes.Name) ?? "Unknown";

        [HttpGet]
        public async Task<IActionResult> GetUsers()
        {
            var users = await _userManager.Users.ToListAsync();
            var userDtos = new List<object>();

            foreach (var user in users)
            {
                var roles = await _userManager.GetRolesAsync(user);
                userDtos.Add(new
                {
                    user.Id,
                    user.UserName,
                    user.Email,
                    user.FullName,
                    user.MustChangePassword,
                    IsLockedOut = user.LockoutEnd.HasValue && user.LockoutEnd.Value > DateTimeOffset.UtcNow,
                    Roles = roles
                });
            }

            return Ok(userDtos);
        }

        [HttpPost]
        public async Task<IActionResult> CreateUser([FromBody] CreateUserRequest request)
        {
            var user = new AppUser
            {
                UserName = request.UserName,
                Email = request.Email,
                FullName = request.FullName,
                MustChangePassword = request.MustChangePassword
            };

            var result = await _userManager.CreateAsync(user, request.Password);
            if (!result.Succeeded)
            {
                return BadRequest(result.Errors);
            }

            if (request.Roles != null && request.Roles.Any())
            {
                await _userManager.AddToRolesAsync(user, request.Roles);
            }

            await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "UserCreated", "User", user.Id,
                $"Benutzer \"{user.UserName}\" angelegt{(request.Roles?.Contains("Admin") == true ? " (Administrator)" : "")}.");

            return Ok(new { user.Id, user.UserName, user.FullName });
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateUser(string id, [FromBody] UpdateUserRequest request)
        {
            var user = await _userManager.FindByIdAsync(id);
            if (user == null) return NotFound();

            var currentRoles = await _userManager.GetRolesAsync(user);

            // Only update roles and password policy as requested
            user.MustChangePassword = request.MustChangePassword;
            await _userManager.UpdateAsync(user);

            if (request.Roles != null)
            {
                await _userManager.RemoveFromRolesAsync(user, currentRoles);
                await _userManager.AddToRolesAsync(user, request.Roles);
            }

            var wasAdmin = currentRoles.Contains("Admin");
            var isAdminNow = request.Roles?.Contains("Admin") == true;
            if (wasAdmin != isAdminNow)
            {
                await _auditLog.LogAsync(CurrentUserId, CurrentUserName, "UserRoleChanged", "User", user.Id,
                    $"Benutzer \"{user.UserName}\" {(isAdminNow ? "zum Administrator gemacht" : "Administrator-Rechte entzogen")}.");
            }

            return Ok(new { user.Id, user.UserName });
        }

        [HttpPut("{id}/lock")]
        public async Task<IActionResult> ToggleLockUser(string id, [FromBody] LockUserRequest request)
        {
            var user = await _userManager.FindByIdAsync(id);
            if (user == null) return NotFound();

            // Prevent self-lockout
            if (user.Id == CurrentUserId)
            {
                return BadRequest("You cannot lock your own account.");
            }

            if (request.IsLockedOut)
            {
                await _userManager.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
            }
            else
            {
                await _userManager.SetLockoutEndDateAsync(user, null);
            }

            await _auditLog.LogAsync(CurrentUserId, CurrentUserName,
                request.IsLockedOut ? "UserLocked" : "UserUnlocked", "User", user.Id,
                $"Benutzer \"{user.UserName}\" {(request.IsLockedOut ? "gesperrt" : "entsperrt")}.");

            return Ok();
        }
    }

    public class CreateUserRequest
    {
        public string UserName { get; set; } = string.Empty;
        public string FullName { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public bool MustChangePassword { get; set; } = true;
        public List<string> Roles { get; set; } = new();
    }

    public class UpdateUserRequest
    {
        public bool MustChangePassword { get; set; }
        public List<string> Roles { get; set; } = new();
    }

    public class LockUserRequest
    {
        public bool IsLockedOut { get; set; }
    }
}
