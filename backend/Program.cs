using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;
using Fido2NetLib;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;
using Solidtrace.Backend.Services;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

// Setup Database
builder.Services.AddDbContext<SolidtraceDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

// FIDO2/WebAuthn - Challenges werden nur kurzzeitig zwischen "options" und "complete"
// zwischengespeichert, dafuer reicht ein einfacher In-Process-Cache (single-instance Deployment).
builder.Services.AddMemoryCache();
builder.Services.AddScoped<LdapService>();
builder.Services.AddScoped<AuditLogService>();
builder.Services.AddSingleton<IFido2>(sp =>
{
    var config = builder.Configuration.GetSection("Fido2");
    return new Fido2(new Fido2Configuration
    {
        ServerDomain = config["ServerDomain"] ?? "localhost",
        ServerName = config["ServerName"] ?? "Solidtrace",
        Origins = new HashSet<string>(config.GetSection("Origins").Get<string[]>() ?? new[] { "http://localhost:5173" })
    });
});

// Setup Identity
// Die statischen Password-Optionen bleiben absichtlich locker (nur Mindestlaenge 1) - die
// eigentliche Komplexitaetspruefung uebernimmt DynamicPasswordComplexityValidator zur Laufzeit
// anhand der DB-Einstellung (SystemSettings.EnforcePasswordComplexity, per Admin-UI schaltbar
// unter /admin/settings). So muss der Server dafuer nicht neugestartet werden.
builder.Services.AddIdentity<AppUser, IdentityRole>(options =>
{
    options.Password.RequireDigit = false;
    options.Password.RequiredLength = 1;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequireUppercase = false;
    options.Password.RequireLowercase = false;

    // Security: Account Lockout
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.AllowedForNewUsers = true;
})
.AddEntityFrameworkStores<SolidtraceDbContext>()
.AddDefaultTokenProviders()
.AddPasswordValidator<Solidtrace.Backend.Security.DynamicPasswordComplexityValidator>();

// Security: Rate Limiting
builder.Services.AddRateLimiter(options =>
{
    options.AddFixedWindowLimiter("LoginPolicy", opt =>
    {
        opt.Window = TimeSpan.FromMinutes(1);
        opt.PermitLimit = 5;
        opt.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
        opt.QueueLimit = 0;
    });
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
});

// Security: Antiforgery
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-TOKEN";
    // We allow setting the cookie so the frontend can read it if needed, but we will provide an endpoint anyway.
});

// Configure Cookies for Auth (HTTP Only, No LocalStorage)
builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.HttpOnly = true;
    if (builder.Environment.IsDevelopment())
    {
        // Dev läuft komplett über HTTP (kein TLS). "Secure" + "SameSite=None" wird von
        // Browsern (z.B. Brave/Chrome) auf HTTP-Verbindungen verworfen, wodurch die
        // Session-Cookie nach dem Login nie ankommt - "Lax" reicht für den
        // Same-Origin-Vite-Proxy in Dev vollkommen aus.
        options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        options.Cookie.SameSite = SameSiteMode.Lax;
    }
    else
    {
        options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
        options.Cookie.SameSite = SameSiteMode.None; // Frontend/Backend koennen in Prod auf unterschiedlichen Origins liegen
    }
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = 401; // Return 401 instead of redirecting for API
        return Task.CompletedTask;
    };
});

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// Setup CORS for Vite Frontend
builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy",
        policy =>
        {
            policy.WithOrigins("http://localhost:5173")
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
});

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseHttpsRedirection();
// Kein UseStaticFiles() mehr - Revisions-Anhaenge liegen jetzt in der DB (RevisionMedia.Data)
// und werden authentifiziert ueber MediaController.GetRevisionMedia ausgeliefert statt vorher
// unauthentifiziert direkt aus wwwroot/uploads.

// Security Headers Middleware
app.Use(async (context, next) =>
{
    context.Response.Headers.Append("X-Frame-Options", "DENY");
    context.Response.Headers.Append("X-Content-Type-Options", "nosniff");
    context.Response.Headers.Append("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self' ws: wss: http:; font-src 'self' data:;");
    await next();
});

app.UseCors("FrontendPolicy");

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// Auto-migrate Database and Seed Data
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<SolidtraceDbContext>();
        context.Database.Migrate();

        var userManager = services.GetRequiredService<UserManager<AppUser>>();
        var roleManager = services.GetRequiredService<RoleManager<IdentityRole>>();
        
        // "Admin" ist die einzige noch verwendete globale Rolle - Projekt-Rechte (Viewer/Editor)
        // sind seit der Einfuehrung von ProjectMembership rein projektbezogen (siehe
        // ProjectsController.GetAccessAsync), keine globale Rolle mehr.
        string[] roleNames = { "Admin" };
        foreach (var roleName in roleNames)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                await roleManager.CreateAsync(new IdentityRole(roleName));
            }
        }

        // Create Default Admin User
        if (await userManager.FindByNameAsync("admin") == null)
        {
            var adminUser = new AppUser { UserName = "admin", Email = "admin@revi.local", FullName = "System Admin" };
            if (app.Environment.IsDevelopment())
            {
                // In Dev, just set it to admin/admin
                var result = await userManager.CreateAsync(adminUser, "admin");
                if (result.Succeeded)
                {
                    await userManager.AddToRoleAsync(adminUser, "Admin");
                }
            }
            else
            {
                // Generate a secure password automatically
                string chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890!@#$%^&*";
                string password = new string(Enumerable.Repeat(chars, 16).Select(s => s[Random.Shared.Next(s.Length)]).ToArray());
                // Ensure complexity requirements are met manually just in case
                password = "A1!" + password;

                adminUser.MustChangePassword = true;

                var result = await userManager.CreateAsync(adminUser, password);
                if (result.Succeeded)
                {
                    await userManager.AddToRoleAsync(adminUser, "Admin");
                    var credFilePath = Path.Combine(Directory.GetCurrentDirectory(), "admin_credentials.txt");
                    File.WriteAllText(credFilePath, $"Username: admin\nPassword: {password}\n\nPlease change this password after your first login!");
                }
            }
        }

        // Zusaetzlicher Test-User ohne Admin-Rolle (fuer Dev/Testing) - Projekt-Rechte bekommt
        // er wie jeder andere User erst durch Owner-Zuweisung oder eine genehmigte Anfrage.
        if (app.Environment.IsDevelopment() && await userManager.FindByNameAsync("editor") == null)
        {
            var editorUser = new AppUser { UserName = "editor", Email = "editor@revi.local", FullName = "Content Editor" };
            await userManager.CreateAsync(editorUser, "editor");
        }

        // Demo-Daten NUR in Development - fuer Vorfuehrungen/Praesentationen. In Produktion
        // bleibt die DB leer, bis echte User echte Projekte anlegen; nichts hiervon laeuft dort.
        if (app.Environment.IsDevelopment())
        {
            const string demoPassword = "Demo123!";
            var demoUsersData = new[]
            {
                ("mueller", "Thomas Müller", "mueller@revi.local"),
                ("schmidt", "Anna Schmidt", "schmidt@revi.local"),
                ("weber", "Julia Weber", "weber@revi.local")
            };

            var demoUsers = new Dictionary<string, AppUser>();
            foreach (var (demoUserName, demoFullName, demoEmail) in demoUsersData)
            {
                var existingDemoUser = await userManager.FindByNameAsync(demoUserName);
                if (existingDemoUser == null)
                {
                    var demoUser = new AppUser { UserName = demoUserName, Email = demoEmail, FullName = demoFullName };
                    await userManager.CreateAsync(demoUser, demoPassword);
                    demoUsers[demoUserName] = demoUser;
                }
                else
                {
                    demoUsers[demoUserName] = existingDemoUser;
                }
            }

            if (!await context.Projects.AnyAsync(p => p.Name == "Firewall Core Rechenzentrum"))
            {
                var mueller = demoUsers["mueller"];
                var schmidt = demoUsers["schmidt"];
                var weber = demoUsers["weber"];

                // Projekt 1: einfache, einzelne Revision.
                var firewallProject = new Project { Name = "Firewall Core Rechenzentrum", Description = "Perimeter-Firewall im Hauptrechenzentrum", OwnerId = mueller.Id };
                context.Projects.Add(firewallProject);
                await context.SaveChangesAsync();

                context.Revisions.Add(new Revision
                {
                    ProjectId = firewallProject.Id,
                    ExecutedBy = mueller.UserName!,
                    ApprovedBy = "IT-Leitung",
                    Version = "1.0",
                    Entries = { new RevisionEntry { Badge = "Security", Text = "Portfreigabe 443/tcp fuer neuen Loadbalancer eingerichtet." } }
                });
                await context.SaveChangesAsync();

                // Projekt 2: zeigt vergebenen Editor-Zugriff (Rechte-Feature).
                var adProject = new Project { Name = "Active Directory Migration", Description = "Umzug von Windows Server 2012 auf 2022", OwnerId = schmidt.Id };
                context.Projects.Add(adProject);
                await context.SaveChangesAsync();

                context.Revisions.Add(new Revision
                {
                    ProjectId = adProject.Id,
                    ExecutedBy = schmidt.UserName!,
                    ApprovedBy = "Projektleitung",
                    Version = "1.0",
                    Entries = { new RevisionEntry { Badge = "New", Text = "Neuer Domain Controller dc03.test.local aufgesetzt." } }
                });
                context.ProjectMemberships.Add(new ProjectMembership
                {
                    ProjectId = adProject.Id,
                    UserId = weber.Id,
                    Role = ProjectRole.Editor,
                    GrantedByUserId = schmidt.Id
                });
                await context.SaveChangesAsync();

                // Projekt 3: zeigt das "Ersetzen"-Feature sowie eine offene Zugriffsanfrage.
                var netProject = new Project { Name = "Netzwerksegmentierung Produktion", Description = "VLAN-Trennung Produktions- und Bueroeinheiten", OwnerId = weber.Id };
                context.Projects.Add(netProject);
                await context.SaveChangesAsync();

                var originalRevision = new Revision
                {
                    ProjectId = netProject.Id,
                    ExecutedBy = weber.UserName!,
                    ApprovedBy = "Netzwerkteam",
                    Version = "1.0",
                    Entries =
                    {
                        new RevisionEntry { Badge = "Change", Text = "VLAN 20 fuer Produktionsanlagen eingerichtet." },
                        new RevisionEntry { Badge = "Change", Text = "VLAN 30 fuer Bueronetzwerk eingerichtet." }
                    }
                };
                context.Revisions.Add(originalRevision);
                await context.SaveChangesAsync();

                var replacementEntries = originalRevision.Entries
                    .Select(e => new RevisionEntry { Badge = e.Badge, Text = e.Text })
                    .ToList();
                replacementEntries[1].IsRemoved = true; // Buero-VLAN nachtraeglich wieder verworfen
                replacementEntries.Add(new RevisionEntry { Badge = "Fix", Text = "Routing-Fehler zwischen VLAN 20 und Kernnetz behoben." });

                originalRevision.IsHistorized = true;
                context.Revisions.Add(new Revision
                {
                    ProjectId = netProject.Id,
                    ExecutedBy = weber.UserName!,
                    ApprovedBy = "Netzwerkteam",
                    Version = "1.1",
                    ReplacesRevisionId = originalRevision.Id,
                    Entries = replacementEntries
                });
                await context.SaveChangesAsync();

                context.ProjectAccessRequests.Add(new ProjectAccessRequest
                {
                    ProjectId = netProject.Id,
                    UserId = mueller.Id,
                    RequestedRole = ProjectRole.Viewer
                });
                await context.SaveChangesAsync();
            }

            // Groessere Menge generierter Demo-User/-Projekte, damit Dashboard und
            // Berechtigungsmatrix auch bei einer realistischen Anzahl Eintraege vorgefuehrt
            // werden koennen. Seeded Random fuer reproduzierbare Zuordnung bei jedem Neustart
            // mit leerer DB (nicht sicherheitsrelevant, nur fuer Demo-Zwecke).
            var flagshipMarkerName = "Firewall Zentrale";
            if (!await context.Projects.AnyAsync(p => p.Name == flagshipMarkerName))
            {
                var rng = new Random(42);

                string[] firstNames = { "Anna", "Ben", "Clara", "David", "Emma", "Felix", "Greta", "Hannes", "Ida", "Jonas",
                                         "Kira", "Lukas", "Mara", "Niklas", "Olivia", "Paul", "Rosa", "Simon", "Tessa", "Uwe" };
                string[] lastNames = { "Fischer", "Wagner", "Becker", "Hoffmann", "Schulz", "Koch", "Bauer", "Richter", "Klein",
                                        "Wolf", "Neumann", "Schwarz", "Zimmermann", "Braun", "Krueger", "Hofmann", "Lange",
                                        "Schmitt", "Werner", "Krause" };

                var demoPool = new List<AppUser>();
                var usedUserNames = new HashSet<string>();
                for (int i = 0; i < firstNames.Length; i++)
                {
                    var first = firstNames[i];
                    var last = lastNames[i];
                    var baseUserName = last.ToLowerInvariant();
                    var genUserName = baseUserName;
                    var suffix = 1;
                    while (usedUserNames.Contains(genUserName) || await userManager.FindByNameAsync(genUserName) != null)
                    {
                        genUserName = $"{baseUserName}{++suffix}";
                    }
                    usedUserNames.Add(genUserName);

                    var genUser = new AppUser { UserName = genUserName, Email = $"{genUserName}@revi.local", FullName = $"{first} {last}" };
                    await userManager.CreateAsync(genUser, demoPassword);
                    demoPool.Add(genUser);
                }

                // Die drei "Story"-User von oben mit einbeziehen, damit sie auch in der
                // groesseren Zuteilung als Mitglieder/Owner auftauchen koennen.
                demoPool.Add(demoUsers["mueller"]);
                demoPool.Add(demoUsers["schmidt"]);
                demoPool.Add(demoUsers["weber"]);

                string[] topics = { "Firewall", "VPN-Zugang", "Serverraum", "Backup-System", "WLAN-Infrastruktur",
                                     "Storage-Cluster", "Monitoring", "Domaenencontroller", "Datenbankserver", "Loadbalancer",
                                     "Druckserver", "Videokonferenzsystem", "Telefonanlage", "Zugangskontrolle", "USV-Anlage" };
                string[] locations = { "Zentrale", "Rechenzentrum Nord", "Rechenzentrum Sued", "Aussenstelle West",
                                        "Homeoffice-Pool", "Produktionshalle", "Logistikzentrum", "Niederlassung Muenchen",
                                        "Niederlassung Hamburg", "Cloud-Umgebung" };
                string[] badgeOptions = { "New", "Change", "Update", "Fix", "Security", "Feature" };

                const int projectsToCreate = 30;
                for (int i = 0; i < projectsToCreate; i++)
                {
                    // Multiplikator 7 (teilerfremd zu locations.Length=10) sorgt dafuer, dass
                    // Topic- und Location-Index in unterschiedlichem Takt durchlaufen und alle
                    // 30 Kombinationen eindeutig bleiben, statt nur 2 Standorte zu wiederholen.
                    var topic = topics[i % topics.Length];
                    var location = locations[(i * 7) % locations.Length];
                    var projectName = $"{topic} {location}";
                    if (await context.Projects.AnyAsync(p => p.Name == projectName)) continue;

                    var owner = demoPool[rng.Next(demoPool.Count)];
                    var project = new Project { Name = projectName, Description = $"IT-Infrastruktur: {topic} in {location}", OwnerId = owner.Id };
                    context.Projects.Add(project);
                    await context.SaveChangesAsync();

                    // Das allererste generierte Projekt bekommt bewusst eine lange Historie
                    // (statt nur 1-4 Revisionen wie die uebrigen), um Suche/Datumsfilter und die
                    // Timeline-Ansicht mit einer realistischen Menge an Eintraegen vorzufuehren.
                    var revisionCount = i == 0 ? 22 : rng.Next(1, 5);

                    Revision? lastRevision = null;
                    for (int r = 0; r < revisionCount; r++)
                    {
                        if (lastRevision != null) lastRevision.IsHistorized = true;

                        var badge = badgeOptions[rng.Next(badgeOptions.Length)];
                        var newRevision = new Revision
                        {
                            ProjectId = project.Id,
                            ExecutedBy = owner.UserName!,
                            ApprovedBy = "IT-Leitung",
                            Version = $"{r + 1}.0",
                            Entries = { new RevisionEntry { Badge = badge, Text = $"{badge}-Massnahme an {topic} ({location}) dokumentiert." } }
                        };
                        context.Revisions.Add(newRevision);
                        await context.SaveChangesAsync();
                        lastRevision = newRevision;
                    }

                    // 0-4 zufaellige Mitgliedschaften mit gemischten Rollen, damit die
                    // Berechtigungsmatrix eine realistische Durchmischung an Zugriffen zeigt.
                    var candidateMembers = demoPool
                        .Where(u => u.Id != owner.Id)
                        .OrderBy(_ => rng.Next())
                        .Take(rng.Next(0, 5));
                    foreach (var member in candidateMembers)
                    {
                        context.ProjectMemberships.Add(new ProjectMembership
                        {
                            ProjectId = project.Id,
                            UserId = member.Id,
                            Role = rng.Next(2) == 0 ? ProjectRole.Viewer : ProjectRole.Editor,
                            GrantedByUserId = owner.Id
                        });
                    }
                    await context.SaveChangesAsync();
                }
            }
        }
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "An error occurred creating the DB.");
    }
}

app.Run();
