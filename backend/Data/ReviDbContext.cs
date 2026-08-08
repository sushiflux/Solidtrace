using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Revi.Backend.Models;

namespace Revi.Backend.Data
{
    public class ReviDbContext : IdentityDbContext<AppUser>
    {
        public ReviDbContext(DbContextOptions<ReviDbContext> options) : base(options) { }

        public DbSet<Project> Projects { get; set; }
        public DbSet<Revision> Revisions { get; set; }
        public DbSet<RevisionEntry> RevisionEntries { get; set; }
        public DbSet<RevisionMedia> RevisionMedia { get; set; }

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            // Configure Entity Relationships
            builder.Entity<Revision>()
                .HasOne(r => r.Project)
                .WithMany(p => p.Revisions)
                .HasForeignKey(r => r.ProjectId)
                .OnDelete(DeleteBehavior.Restrict); // Prevent accidental deletions of projects with revisions
        }

        public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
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
                
                throw new InvalidOperationException("Revisions cannot be modified or deleted to ensure compliance and auditability.");
            }

            return await base.SaveChangesAsync(cancellationToken);
        }
    }
}
