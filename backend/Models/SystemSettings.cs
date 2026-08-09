namespace Solidtrace.Backend.Models
{
    // Single-row Tabelle fuer global schaltbare System-Einstellungen.
    // Es existiert immer genau eine Zeile mit Id = 1 (siehe SolidtraceDbContext Seed-Daten).
    public class SystemSettings
    {
        public int Id { get; set; }

        // Granulare Passwort-Regeln statt eines einzelnen An/Aus-Schalters - Admin bestimmt
        // Mindestlaenge und welche Zeichenklassen erzwungen werden. Defaults entsprechen
        // "aus" (bestehende einfache Passwoerter wie admin/admin bleiben gueltig).
        public int PasswordMinLength { get; set; } = 1;
        public bool PasswordRequireDigit { get; set; } = false;
        public bool PasswordRequireUppercase { get; set; } = false;
        public bool PasswordRequireLowercase { get; set; } = false;
        public bool PasswordRequireSpecialChar { get; set; } = false;

        public bool EnableTotp { get; set; } = false;
        public bool EnableFido2 { get; set; } = false;

        // LDAP/Active-Directory-Anbindung. Das Bind-Passwort liegt nie im Klartext in der DB -
        // LdapService verschluesselt es beim Speichern ueber ASP.NET Core Data Protection und
        // entschluesselt es nur intern fuer den eigentlichen Bind-Versuch (siehe LdapService.cs).
        public bool LdapEnabled { get; set; } = false;
        public string LdapHost { get; set; } = string.Empty;
        public int LdapPort { get; set; } = 389;
        public bool LdapUseSsl { get; set; } = false;
        public bool LdapUseStartTls { get; set; } = false;
        public string LdapBindDn { get; set; } = string.Empty;
        public string LdapBindPasswordEncrypted { get; set; } = string.Empty;
        public string LdapBaseDn { get; set; } = string.Empty;
    }
}
