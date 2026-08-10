using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;
using Xunit;

namespace Solidtrace.Backend.Tests
{
    public class HashChainTests
    {
        private static SolidtraceDbContext NewContext()
        {
            var options = new DbContextOptionsBuilder<SolidtraceDbContext>()
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .Options;
            return new SolidtraceDbContext(options);
        }

        private static Project SeedProject(SolidtraceDbContext db)
        {
            var project = new Project { Name = "Testprojekt" };
            db.Projects.Add(project);
            db.SaveChanges();
            return project;
        }

        private static Revision MakeRevision(int projectId, string newValue = "Neuer Wert") => new()
        {
            ProjectId = projectId,
            OldValue = "Alt",
            NewValue = newValue,
            Reason = "Weil",
            DeviceOrIP = "Firewall 10.0.0.1",
            ApprovedBy = "Chef",
            ExecutedBy = "tester",
            Version = "1.0",
            Entries =
            {
                new RevisionEntry
                {
                    Badge = "Config",
                    Text = "Ursprünglicher Text",
                    Media = { new RevisionMedia { FileName = "vorher.png", FilePath = "/uploads/vorher.png", MediaType = "Image" } }
                }
            }
        };

        [Fact]
        public void ErsteRevision_StartetMitGenesisHash()
        {
            using var db = NewContext();
            var project = SeedProject(db);

            var revision = MakeRevision(project.Id);
            db.Revisions.Add(revision);
            db.SaveChanges();

            Assert.Equal("GENESIS_HASH", revision.PreviousHash);
            Assert.False(string.IsNullOrEmpty(revision.CurrentHash));
        }

        [Fact]
        public void ZweiteRevision_VerkettetSichAnDenHashDerErsten()
        {
            using var db = NewContext();
            var project = SeedProject(db);

            var first = MakeRevision(project.Id);
            db.Revisions.Add(first);
            db.SaveChanges();

            var second = MakeRevision(project.Id, newValue: "Noch ein Wert");
            db.Revisions.Add(second);
            db.SaveChanges();

            Assert.Equal(first.CurrentHash, second.PreviousHash);
            Assert.NotEqual(first.CurrentHash, second.CurrentHash);
        }

        [Fact]
        public void UnterschiedlicheBeweismittel_ErgebenUnterschiedlichenHash()
        {
            // Beweist, dass Entries/Media tatsaechlich Teil des Hashes sind (Kernaussage der App).
            using var db1 = NewContext();
            var project1 = SeedProject(db1);
            var revisionA = MakeRevision(project1.Id);
            revisionA.Entries[0].Text = "Text A";
            db1.Revisions.Add(revisionA);
            db1.SaveChanges();

            using var db2 = NewContext();
            var project2 = SeedProject(db2);
            var revisionB = MakeRevision(project2.Id);
            revisionB.Entries[0].Text = "Text B";
            db2.Revisions.Add(revisionB);
            db2.SaveChanges();

            Assert.NotEqual(revisionA.CurrentHash, revisionB.CurrentHash);
        }

        [Fact]
        public void AendernEinerBestehendenRevision_WirftException()
        {
            using var db = NewContext();
            var project = SeedProject(db);
            var revision = MakeRevision(project.Id);
            db.Revisions.Add(revision);
            db.SaveChanges();

            revision.NewValue = "Manipuliert";

            Assert.Throws<InvalidOperationException>(() => db.SaveChanges());
        }

        [Fact]
        public void AendernEinesRevisionEntryNachSpeichern_WirftException()
        {
            using var db = NewContext();
            var project = SeedProject(db);
            var revision = MakeRevision(project.Id);
            db.Revisions.Add(revision);
            db.SaveChanges();

            revision.Entries[0].Text = "Nachtraeglich manipuliert";

            Assert.Throws<InvalidOperationException>(() => db.SaveChanges());
        }

        [Fact]
        public void LoeschenEinerRevisionMedia_WirftException()
        {
            using var db = NewContext();
            var project = SeedProject(db);
            var revision = MakeRevision(project.Id);
            db.Revisions.Add(revision);
            db.SaveChanges();

            db.RevisionMedia.Remove(revision.Entries[0].Media[0]);

            Assert.Throws<InvalidOperationException>(() => db.SaveChanges());
        }

        [Fact]
        public void Historisieren_IstErlaubt()
        {
            using var db = NewContext();
            var project = SeedProject(db);
            var revision = MakeRevision(project.Id);
            db.Revisions.Add(revision);
            db.SaveChanges();

            revision.IsHistorized = true;

            var exception = Record.Exception(() => db.SaveChanges());
            Assert.Null(exception);
        }

        [Fact]
        public void ComputeHash_IstUnabhaengigVomDateTimeKind()
        {
            // Regression: SQL Server (datetime2) liefert beim Zurücklesen DateTimeKind.Unspecified
            // statt des urspruenglichen Kind.Utc. Waere die Hash-Berechnung Kind-sensitiv (z.B.
            // ueber "O"-Formatierung), wuerde jede frisch angelegte Revision nach dem naechsten
            // Laden aus der DB faelschlich als manipuliert markiert werden.
            var ticks = DateTime.UtcNow.Ticks;
            var revisionUtc = MakeRevision(1);
            revisionUtc.Timestamp = new DateTime(ticks, DateTimeKind.Utc);

            var revisionUnspecified = MakeRevision(1);
            revisionUnspecified.Timestamp = new DateTime(ticks, DateTimeKind.Unspecified);

            Assert.Equal(revisionUtc.ComputeHash(), revisionUnspecified.ComputeHash());
        }

        [Fact]
        public void EntriesFingerprint_IstUnabhaengigVonDerCollectionReihenfolge()
        {
            // Regression: EF Core garantiert bei Include() keine stabile Reihenfolge fuer
            // Collections. Ohne Sortierung nach Id koennte ein rein reihenfolge-bedingter
            // Unterschied beim Neuladen faelschlich als Manipulation gewertet werden.
            var timestamp = DateTime.UtcNow;
            var entryOne = new RevisionEntry { Id = 1, Badge = "Erstens", Text = "A" };
            var entryTwo = new RevisionEntry { Id = 2, Badge = "Zweitens", Text = "B" };

            var revisionInOrder = MakeRevision(1);
            revisionInOrder.Timestamp = timestamp;
            revisionInOrder.Entries = new List<RevisionEntry> { entryOne, entryTwo };

            var revisionReversed = MakeRevision(1);
            revisionReversed.Timestamp = timestamp;
            revisionReversed.Entries = new List<RevisionEntry> { entryTwo, entryOne };

            Assert.Equal(revisionInOrder.ComputeHash(), revisionReversed.ComputeHash());
        }

        [Fact]
        public void ReplacesRevisionId_IstTeilDesHashes()
        {
            // Beweist, dass sich der "ersetzt Revision X"-Verweis nicht nachtraeglich unbemerkt
            // faelschen liesse, ohne die Kette zu brechen (siehe Revision.ComputeHash).
            var revisionOhneVerweis = MakeRevision(1);
            var revisionMitVerweis = MakeRevision(1);
            revisionMitVerweis.ReplacesRevisionId = 42;

            Assert.NotEqual(revisionOhneVerweis.ComputeHash(), revisionMitVerweis.ComputeHash());
        }

        [Fact]
        public void IsRemoved_IstTeilDesHashes()
        {
            // Beweist, dass sich ein Eintrag nicht nachtraeglich unbemerkt als "entfernt"
            // markieren (oder wieder zuruecknehmen) liesse, ohne die Kette zu brechen.
            var revisionOhne = MakeRevision(1);
            var revisionMit = MakeRevision(1);
            revisionMit.Entries[0].IsRemoved = true;

            Assert.NotEqual(revisionOhne.ComputeHash(), revisionMit.ComputeHash());
        }

        [Fact]
        public void Ersetzen_KopiertVerweisUndBleibtVerkettet()
        {
            // End-to-End auf Modellebene: eine "Ersetzen"-Revision ist eine ganz normale neue
            // Revision mit gesetztem ReplacesRevisionId - sie haengt sich wie jede andere an die
            // bestehende Kette an, die urspruengliche Revision bleibt dabei unangetastet.
            using var db = NewContext();
            var project = SeedProject(db);

            var original = MakeRevision(project.Id);
            db.Revisions.Add(original);
            db.SaveChanges();
            var originalHash = original.CurrentHash;

            var replacement = MakeRevision(project.Id, newValue: "Korrigierter Wert");
            replacement.ReplacesRevisionId = original.Id;
            replacement.Entries[0].IsRemoved = true;
            db.Revisions.Add(replacement);
            db.SaveChanges();

            Assert.Equal(originalHash, original.CurrentHash); // unveraendert
            Assert.Equal(original.CurrentHash, replacement.PreviousHash);
            Assert.Equal(original.Id, replacement.ReplacesRevisionId);
        }

        [Fact]
        public void UnterschiedlicheDateiInhalte_ErgebenUnterschiedlichenHash()
        {
            // Beweist, dass die tatsaechlichen Datei-Bytes (nicht nur Dateiname/Pfad/Typ) Teil
            // des Hashes sind - sonst koennte man das gespeicherte Bild/Video direkt in der DB
            // austauschen (z.B. ein manipuliertes Beweisfoto), ohne dass die Kette bricht.
            var revisionA = MakeRevision(1);
            revisionA.Entries[0].Media[0].Data = new byte[] { 1, 2, 3 };

            var revisionB = MakeRevision(1);
            revisionB.Entries[0].Media[0].Data = new byte[] { 4, 5, 6 };

            Assert.NotEqual(revisionA.ComputeHash(), revisionB.ComputeHash());
        }
    }
}
