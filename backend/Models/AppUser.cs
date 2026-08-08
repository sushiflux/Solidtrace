using Microsoft.AspNetCore.Identity;

namespace Revi.Backend.Models
{
    public class AppUser : IdentityUser
    {
        public string? FullName { get; set; }
    }
}
