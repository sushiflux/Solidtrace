using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Models;

namespace Solidtrace.Backend.Data
{
    public class SolidtraceDbContext : IdentityDbContext<AppUser>
    {
        public SolidtraceDbContext(DbContextOptions<SolidtraceDbContext> options) : base(options) { }

        public DbSet<Project> Projects { get; set; }
        public DbSet<Revision> Revisions { get; set; }
        public DbSet<RevisionEntry> RevisionEntries { get; set; }
        public DbSet<RevisionMedia> RevisionMedia { get; set; }
        public DbSet<SystemSettings> SystemSettings { get; set; }
        public DbSet<FidoCredential> FidoCredentials { get; set; }
        public DbSet<ProjectMembership> ProjectMemberships { get; set; }
        public DbSet<ProjectAccessRequest> ProjectAccessRequests { get; set; }
        public DbSet<AuditLogEntry> AuditLogEntries { get; set; }
        public DbSet<MediaBlob> MediaBlobs { get; set; }

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            // Configure Entity Relationships
            builder.Entity<Revision>()
                .HasOne(r => r.Project)
                .WithMany(p => p.Revisions)
                .HasForeignKey(r => r.ProjectId)
                .OnDelete(DeleteBehavior.Restrict); // Prevent accidental deletions of projects with revisions

            // Selbstreferenz fuer "Ersetzen": Restrict statt Cascade, sonst meldet SQL Server einen
            // Fehler wegen mehrerer moeglicher Kaskadenpfade auf dieselbe Tabelle. Revisionen werden
            // ohnehin nie geloescht, die Restriktion greift also nur theoretisch.
            builder.Entity<Revision>()
                .HasOne(r => r.ReplacesRevision)
                .WithMany()
                .HasForeignKey(r => r.ReplacesRevisionId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<Project>()
                .HasOne(p => p.Owner)
                .WithMany()
                .HasForeignKey(p => p.OwnerId)
                .OnDelete(DeleteBehavior.Restrict);

            // HasDefaultValue(true) betrifft nur den SQL-Spalten-DEFAULT (wichtig fuer das
            // Migrations-Scaffolding, das sonst faelschlich "false" generiert), NICHT das
            // eigentliche Insert-Verhalten. Ohne ValueGeneratedNever() behandelt EF Core die
            // Spalte als "vom Server generiert" und ignoriert dabei den tatsaechlichen C#-Wert
            // bei JEDEM Insert (auch wenn er explizit true ist!) zugunsten des DB-Defaults -
            // das war ein echter Bug: alle neu angelegten Projekte wurden dadurch deaktiviert.
            builder.Entity<Project>()
                .Property(p => p.IsActive)
                .HasDefaultValue(true)
                .ValueGeneratedNever();

            // Genau ein Rollen-Eintrag pro (Projekt, User) - ein zweiter Grant ueberschreibt den
            // ersten (Upsert im AccessController), statt einen weiteren Datensatz anzulegen.
            builder.Entity<ProjectMembership>()
                .HasIndex(m => new { m.ProjectId, m.UserId })
                .IsUnique();

            builder.Entity<ProjectMembership>()
                .HasOne(m => m.Project)
                .WithMany(p => p.Memberships)
                .HasForeignKey(m => m.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<ProjectMembership>()
                .HasOne(m => m.User)
                .WithMany()
                .HasForeignKey(m => m.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<ProjectMembership>()
                .HasOne(m => m.GrantedByUser)
                .WithMany()
                .HasForeignKey(m => m.GrantedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<ProjectAccessRequest>()
                .HasOne(r => r.Project)
                .WithMany(p => p.AccessRequests)
                .HasForeignKey(r => r.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<ProjectAccessRequest>()
                .HasOne(r => r.User)
                .WithMany()
                .HasForeignKey(r => r.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<ProjectAccessRequest>()
                .HasOne(r => r.ResolvedByUser)
                .WithMany()
                .HasForeignKey(r => r.ResolvedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<FidoCredential>()
                .HasIndex(c => c.CredentialId)
                .IsUnique();

            builder.Entity<FidoCredential>()
                .HasOne(c => c.User)
                .WithMany()
                .HasForeignKey(c => c.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            // Fixe Single-Row-Einstellungstabelle mit Id = 1
            builder.Entity<Models.SystemSettings>().HasData(new Models.SystemSettings
            {
                Id = 1,
                PasswordMinLength = 1,
                PasswordRequireDigit = false,
                PasswordRequireUppercase = false,
                PasswordRequireLowercase = false,
                PasswordRequireSpecialChar = false
            });
        }

        // WICHTIG: DbContext.SaveChanges() (synchron) ruft NICHT automatisch SaveChangesAsync auf -
        // das sind komplett getrennte Codepfade in EF Core. Ohne diese beiden Overrides koennte die
        // Hash-Verkettung und der Manipulationsschutz unten trivial umgangen werden, indem irgendwo
        // im Code (oder in Zukunft) einfach die synchrone Variante aufgerufen wird.
        public override int SaveChanges(bool acceptAllChangesOnSuccess)
        {
            ApplyHashChainAndGuardsAsync(default).GetAwaiter().GetResult();
            return base.SaveChanges(acceptAllChangesOnSuccess);
        }

        public override int SaveChanges() => SaveChanges(true);

        public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            await ApplyHashChainAndGuardsAsync(cancellationToken);
            return await base.SaveChangesAsync(cancellationToken);
        }

        private async Task ApplyHashChainAndGuardsAsync(CancellationToken cancellationToken)
        {
            // Automatic Hash Chaining before saving
            var entries = ChangeTracker.Entries<Revision>()
                .Where(e => e.State == EntityState.Added)
                .ToList();

            if (entries.Any())
            {
                // We need to get the latest hash for each project being modified
                var projectIds = entries.Select(e => e.Entity.ProjectId).Distinct().ToList();
                
                foreach (var projectId in projectIds)
                {
                    // Find the last revision for this project in the database
                    var lastRevision = await Revisions
                        .Where(r => r.ProjectId == projectId)
                        .OrderByDescending(r => r.Id)
                        .FirstOrDefaultAsync(cancellationToken);

                    var currentPreviousHash = lastRevision?.CurrentHash ?? "GENESIS_HASH";

                    // Process all new revisions for this project
                    var newRevisions = entries
                        .Where(e => e.Entity.ProjectId == projectId)
                        .Select(e => e.Entity)
                        .ToList();

                    foreach (var rev in newRevisions)
                    {
                        rev.PreviousHash = currentPreviousHash;
                        rev.CalculateHash();
                        currentPreviousHash = rev.CurrentHash;
                    }
                }
            }

            // Prevent Modifying or Deleting Revisions
            var modifiedOrDeletedRevisions = ChangeTracker.Entries<Revision>()
                .Where(e => e.State == EntityState.Modified || e.State == EntityState.Deleted)
                .ToList();

            foreach (var entry in modifiedOrDeletedRevisions)
            {
                // Allow modification ONLY if we are setting IsHistorized to true
                if (entry.State == EntityState.Modified)
                {
                    var isHistorizedProp = entry.Property(e => e.IsHistorized);
                    if (isHistorizedProp.IsModified && (bool)isHistorizedProp.CurrentValue! == true)
                    {
                        continue; // Allowed to historize
                    }
                }

                throw new InvalidOperationException("Revisions cannot be modified or deleted - integrity and auditability depend on it.");
            }

            // Die Beweismittel (Entries/Media) sind Teil des Hashes (siehe Revision.CalculateHash) -
            // sie duerfen nach dem Anlegen genauso wenig veraendert oder geloescht werden wie die
            // Revision selbst, sonst waere die Kette nur auf dem Papier manipulationssicher.
            var lockedChildStates = new[] { EntityState.Modified, EntityState.Deleted };
            if (ChangeTracker.Entries<RevisionEntry>().Any(e => lockedChildStates.Contains(e.State))
                || ChangeTracker.Entries<RevisionMedia>().Any(e => lockedChildStates.Contains(e.State)))
            {
                throw new InvalidOperationException("Revision entries and media cannot be modified or deleted - integrity and auditability depend on it.");
            }

            // Das Audit-Log selbst muss genauso unveraenderlich sein wie die Revisionen, sonst
            // koennte jemand mit DB-Zugriff seine eigenen Spuren (z.B. "Systemeinstellung
            // geaendert") nachtraeglich verwischen.
            if (ChangeTracker.Entries<AuditLogEntry>().Any(e => lockedChildStates.Contains(e.State)))
            {
                throw new InvalidOperationException("Audit log entries cannot be modified or deleted - integrity and auditability depend on it.");
            }
        }
    }
}
