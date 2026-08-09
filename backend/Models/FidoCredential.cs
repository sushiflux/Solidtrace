using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    // Ein registrierter FIDO2/WebAuthn-Sicherheitsschluessel (oder Plattform-Authenticator wie
    // Windows Hello/Touch ID) fuer einen Nutzer. Ein Nutzer kann mehrere haben (z.B. YubiKey +
    // Laptop-Fingerabdruck).
    public class FidoCredential
    {
        public int Id { get; set; }

        public string UserId { get; set; } = string.Empty;
        [JsonIgnore]
        public AppUser? User { get; set; }

        public string Nickname { get; set; } = string.Empty;
        public byte[] CredentialId { get; set; } = Array.Empty<byte>();
        public byte[] PublicKey { get; set; } = Array.Empty<byte>();
        public uint SignCount { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
