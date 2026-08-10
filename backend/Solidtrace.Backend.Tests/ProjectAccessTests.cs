using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Controllers;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;
using Solidtrace.Backend.Services;
using System.Security.Claims;
using Xunit;

namespace Solidtrace.Backend.Tests
{
    public class ProjectAccessTests
    {
        private static SolidtraceDbContext NewContext()
        {
            var options = new DbContextOptionsBuilder<SolidtraceDbContext>()
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .Options;
            return new SolidtraceDbContext(options);
        }

        private static AuditLogService NewAuditLog(SolidtraceDbContext db) => new(db);

        private static void SetUser(ControllerBase controller, string userId, bool isAdmin = false)
        {
            var claims = new List<Claim> { new(ClaimTypes.NameIdentifier, userId) };
            if (isAdmin) claims.Add(new Claim(ClaimTypes.Role, "Admin"));
            controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test")) }
            };
        }

        private static Project SeedProjectWithOwner(SolidtraceDbContext db, string ownerId)
        {
            var project = new Project { Name = "Testprojekt", OwnerId = ownerId };
            db.Projects.Add(project);
            db.SaveChanges();
            return project;
        }

        private static RevisionRequest MakeRevisionRequest() => new()
        {
            Entries = { new RevisionEntryRequest { Badge = "Config", Text = "Text" } }
        };

        [Fact]
        public async Task Owner_KannOhneMembershipSchreiben()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");

            var controller = new ProjectsController(db, NewAuditLog(db));
            SetUser(controller, "owner-1");

            var result = await controller.CreateRevision(project.Id, MakeRevisionRequest());

            Assert.IsType<OkObjectResult>(result);
        }

        [Fact]
        public async Task FremderUser_OhneMembership_DarfNichtLesen()
        {
            // Kernaussage der neuen Zugriffslogik: Lesen ist NICHT mehr automatisch fuer jeden
            // eingeloggten User erlaubt, sondern erfordert Owner-Status, eine Mitgliedschaft
            // oder die Admin-Rolle.
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");

            var controller = new ProjectsController(db, NewAuditLog(db));
            SetUser(controller, "stranger-1");

            var result = await controller.GetRevisions(project.Id);

            Assert.IsType<ForbidResult>(result);
        }

        [Fact]
        public async Task ViewerMembership_DarfLesenAberNichtSchreiben()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");
            db.ProjectMemberships.Add(new ProjectMembership { ProjectId = project.Id, UserId = "viewer-1", Role = ProjectRole.Viewer, GrantedByUserId = "owner-1" });
            db.SaveChanges();

            var controller = new ProjectsController(db, NewAuditLog(db));
            SetUser(controller, "viewer-1");

            var readResult = await controller.GetRevisions(project.Id);
            Assert.IsType<OkObjectResult>(readResult);

            var writeResult = await controller.CreateRevision(project.Id, MakeRevisionRequest());
            Assert.IsType<ForbidResult>(writeResult);
        }

        [Fact]
        public async Task EditorMembership_DarfLesenUndSchreiben()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");
            db.ProjectMemberships.Add(new ProjectMembership { ProjectId = project.Id, UserId = "editor-1", Role = ProjectRole.Editor, GrantedByUserId = "owner-1" });
            db.SaveChanges();

            var controller = new ProjectsController(db, NewAuditLog(db));
            SetUser(controller, "editor-1");

            var writeResult = await controller.CreateRevision(project.Id, MakeRevisionRequest());
            Assert.IsType<OkObjectResult>(writeResult);
        }

        [Fact]
        public async Task Admin_DarfImmerLesenUndSchreiben_OhneMembership()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");

            var controller = new ProjectsController(db, NewAuditLog(db));
            SetUser(controller, "admin-1", isAdmin: true);

            var writeResult = await controller.CreateRevision(project.Id, MakeRevisionRequest());
            Assert.IsType<OkObjectResult>(writeResult);
        }

        [Fact]
        public async Task RequestAccess_ErzeugtPendingRequest_UndVerhindertDuplikate()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");

            var controller = new AccessController(db, null!, NewAuditLog(db));
            SetUser(controller, "requester-1");

            var first = await controller.RequestAccess(project.Id, new RequestAccessRequest { Role = ProjectRole.Editor });
            Assert.IsType<OkResult>(first);

            var duplicate = await controller.RequestAccess(project.Id, new RequestAccessRequest { Role = ProjectRole.Editor });
            Assert.IsType<BadRequestObjectResult>(duplicate);

            Assert.Single(db.ProjectAccessRequests);
        }

        [Fact]
        public async Task ApproveRequest_LegtMembershipAn_UndSetztStatus()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");
            db.ProjectAccessRequests.Add(new ProjectAccessRequest { ProjectId = project.Id, UserId = "requester-1", RequestedRole = ProjectRole.Editor });
            db.SaveChanges();
            var requestId = db.ProjectAccessRequests.Single().Id;

            var controller = new AccessController(db, null!, NewAuditLog(db));
            SetUser(controller, "owner-1");

            var result = await controller.ApproveRequest(requestId);
            Assert.IsType<OkResult>(result);

            var membership = db.ProjectMemberships.Single();
            Assert.Equal("requester-1", membership.UserId);
            Assert.Equal(ProjectRole.Editor, membership.Role);

            var request = db.ProjectAccessRequests.Single();
            Assert.Equal(AccessRequestStatus.Approved, request.Status);
        }

        [Fact]
        public async Task RejectRequest_LegtKeineMembershipAn()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");
            db.ProjectAccessRequests.Add(new ProjectAccessRequest { ProjectId = project.Id, UserId = "requester-1", RequestedRole = ProjectRole.Viewer });
            db.SaveChanges();
            var requestId = db.ProjectAccessRequests.Single().Id;

            var controller = new AccessController(db, null!, NewAuditLog(db));
            SetUser(controller, "owner-1");

            var result = await controller.RejectRequest(requestId);
            Assert.IsType<OkResult>(result);

            Assert.Empty(db.ProjectMemberships);
            Assert.Equal(AccessRequestStatus.Rejected, db.ProjectAccessRequests.Single().Status);
        }

        [Fact]
        public async Task NichtOwner_DarfAnfrageNichtGenehmigen()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");
            db.ProjectAccessRequests.Add(new ProjectAccessRequest { ProjectId = project.Id, UserId = "requester-1", RequestedRole = ProjectRole.Viewer });
            db.SaveChanges();
            var requestId = db.ProjectAccessRequests.Single().Id;

            var controller = new AccessController(db, null!, NewAuditLog(db));
            SetUser(controller, "irgendjemand-anders");

            var result = await controller.ApproveRequest(requestId);
            Assert.IsType<ForbidResult>(result);
        }

        [Fact]
        public async Task RevokeAccess_EntferntMembership()
        {
            using var db = NewContext();
            var project = SeedProjectWithOwner(db, "owner-1");
            db.ProjectMemberships.Add(new ProjectMembership { ProjectId = project.Id, UserId = "editor-1", Role = ProjectRole.Editor, GrantedByUserId = "owner-1" });
            db.SaveChanges();

            var controller = new AccessController(db, null!, NewAuditLog(db));
            SetUser(controller, "owner-1");

            var result = await controller.RevokeAccess(project.Id, "editor-1");
            Assert.IsType<OkResult>(result);
            Assert.Empty(db.ProjectMemberships);
        }
    }
}
