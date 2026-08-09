using Microsoft.AspNetCore.DataProtection;
using Novell.Directory.Ldap;

namespace Solidtrace.Backend.Services
{
    public record LdapEntryPreview(string Dn, string DisplayName);
    public record LdapTestResult(bool Success, string Message, List<LdapEntryPreview> Entries);

    public record LdapConnectionParams(
        string Host,
        int Port,
        bool UseSsl,
        bool UseStartTls,
        string BindDn,
        string BindPassword,
        string BaseDn);

    // Kapselt sowohl die Verschluesselung des Bind-Passworts (nie im Klartext in der DB, siehe
    // SystemSettings.LdapBindPasswordEncrypted) als auch den eigentlichen Verbindungstest gegen
    // den LDAP-/AD-Server. Novell.Directory.Ldap ist eine rein verwaltete (managed) Bibliothek -
    // im Gegensatz zu System.DirectoryServices.Protocols braucht sie keine nativen libldap-Pakete
    // im Docker-Image, das war der Grund fuer die Wahl.
    public class LdapService
    {
        private readonly IDataProtector _protector;

        public LdapService(IDataProtectionProvider dataProtectionProvider)
        {
            _protector = dataProtectionProvider.CreateProtector("Solidtrace.LdapBindPassword.v1");
        }

        public string Encrypt(string plainPassword) => _protector.Protect(plainPassword);

        public string Decrypt(string encryptedPassword)
        {
            try
            {
                return _protector.Unprotect(encryptedPassword);
            }
            catch
            {
                // Falsches/kaputtes Ciphertext (z.B. nach Data-Protection-Key-Rotation) - lieber
                // leeres Passwort als eine Exception, die den ganzen Request-Handler crasht.
                return string.Empty;
            }
        }

        public async Task<LdapTestResult> TestConnectionAsync(LdapConnectionParams p)
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            var ct = cts.Token;

            try
            {
                using var conn = new LdapConnection();
                if (p.UseSsl)
                {
                    conn.SecureSocketLayer = true;
                }

                await conn.ConnectAsync(p.Host, p.Port, ct);

                if (p.UseStartTls)
                {
                    await conn.StartTlsAsync(ct);
                }

                await conn.BindAsync(p.BindDn, p.BindPassword, ct);

                var entries = new List<LdapEntryPreview>();
                var results = await conn.SearchAsync(p.BaseDn, LdapConnection.ScopeOne, "(objectClass=*)", null, false, ct);

                while (await results.HasMoreAsync(ct) && entries.Count < 20)
                {
                    LdapEntry entry;
                    try
                    {
                        entry = await results.NextAsync(ct);
                    }
                    catch (LdapReferralException)
                    {
                        continue;
                    }

                    entries.Add(new LdapEntryPreview(entry.Dn, ExtractDisplayName(entry)));
                }

                conn.Disconnect();

                var message = entries.Count > 0
                    ? $"Verbindung erfolgreich. {entries.Count} Eintrag(e) direkt unter der Base DN gefunden."
                    : "Verbindung und Bind erfolgreich, aber unter der Base DN wurden keine Einträge gefunden.";

                return new LdapTestResult(true, message, entries);
            }
            catch (LdapException ex)
            {
                return new LdapTestResult(false, DescribeError(ex), new List<LdapEntryPreview>());
            }
            catch (OperationCanceledException)
            {
                return new LdapTestResult(false, "Zeitüberschreitung - der Server hat innerhalb von 10 Sekunden nicht geantwortet.", new List<LdapEntryPreview>());
            }
            catch (Exception ex)
            {
                return new LdapTestResult(false, $"Verbindung fehlgeschlagen: {ex.Message}", new List<LdapEntryPreview>());
            }
        }

        private static string ExtractDisplayName(LdapEntry entry)
        {
            // entry.Get() wirft (statt null zurueckzugeben), wenn das Attribut auf diesem Eintrag
            // nicht existiert - deshalb vorher mit Contains() pruefen statt try/catch pro Attribut.
            foreach (var attrName in new[] { "cn", "displayName", "ou", "dc", "name" })
            {
                if (entry.Contains(attrName))
                {
                    return entry.Get(attrName).StringValue;
                }
            }
            return entry.Dn;
        }

        private static string DescribeError(LdapException ex) => ex.ResultCode switch
        {
            LdapException.InvalidCredentials => "Anmeldung fehlgeschlagen: Bind-DN oder Passwort falsch.",
            LdapException.NoSuchObject => "Die angegebene Base DN wurde auf dem Server nicht gefunden.",
            LdapException.ConnectError => $"Server nicht erreichbar unter der angegebenen Adresse ({ex.Message}).",
            _ => $"Verbindung fehlgeschlagen: {ex.LdapErrorMessage ?? ex.Message}"
        };
    }
}
