using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Solidtrace.Backend.Data;
using Solidtrace.Backend.Models;
using System.Security.Claims;

namespace Solidtrace.Backend.Controllers
{
    // Kein rollen- oder projektbezogener Check beim Upload selbst - er landet erstmal nur in
    // einer temporaeren Staging-Zeile (MediaBlob). Die eigentliche Durchsetzung passiert
    // projektbezogen in ProjectsController.CreateRevision, wenn der Blob tatsaechlich einer
    // Revision zugeordnet wird. Der Download-Endpoint unten verlangt nur eine gueltige
    // Anmeldung (kein anonymer Zugriff mehr wie zuvor bei UseStaticFiles).
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class MediaController : ControllerBase
    {
        private readonly SolidtraceDbContext _context;

        public MediaController(SolidtraceDbContext context)
        {
            _context = context;
        }

        private string CurrentUserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

        private const long MaxFileSizeBytes = 50 * 1024 * 1024; // 50 MB

        [HttpPost("upload")]
        [RequestSizeLimit(MaxFileSizeBytes)]
        public async Task<IActionResult> Upload(IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest("No file uploaded.");

            if (file.Length > MaxFileSizeBytes)
                return BadRequest($"File exceeds the maximum allowed size of {MaxFileSizeBytes / 1024 / 1024} MB.");

            var allowedExtensions = new[] { ".png", ".jpg", ".jpeg", ".mp4", ".mkv" };
            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();

            if (!allowedExtensions.Contains(extension))
                return BadRequest("Invalid file type.");

            if (!await IsValidFileSignature(file, extension))
                return BadRequest("File content does not match the extension.");

            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);

            var mediaType = (extension == ".mp4" || extension == ".mkv") ? "Video" : "Image";
            var contentType = extension switch
            {
                ".png" => "image/png",
                ".jpg" or ".jpeg" => "image/jpeg",
                ".mp4" => "video/mp4",
                ".mkv" => "video/x-matroska",
                _ => "application/octet-stream"
            };

            var blob = new MediaBlob
            {
                FileName = file.FileName,
                MediaType = mediaType,
                ContentType = contentType,
                Data = ms.ToArray(),
                UploadedByUserId = CurrentUserId
            };
            _context.MediaBlobs.Add(blob);
            await _context.SaveChangesAsync();

            // "url" bleibt aus Frontend-Sicht ein Bezeichner, den man 1:1 in RevisionMediaRequest
            // zurueckschickt - hier ist es (anders als frueher ein Pfad) die Blob-Id als String.
            return Ok(new { url = blob.Id.ToString(), mediaType, originalName = file.FileName });
        }

        // Liefert die bei einer Revision gespeicherte Datei aus der Datenbank aus. BlobId ist
        // hier der stabile Bezeichner von RevisionMedia (siehe RevisionMedia.BlobId), nicht der
        // urspruengliche MediaBlob-Staging-Eintrag - der ist zu diesem Zeitpunkt laengst geloescht.
        [HttpGet("revision-media/{blobId:guid}")]
        public async Task<IActionResult> GetRevisionMedia(Guid blobId)
        {
            var media = await _context.RevisionMedia
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.BlobId == blobId);
            if (media == null) return NotFound();

            return File(media.Data, media.ContentType, media.FileName);
        }

        private async Task<bool> IsValidFileSignature(IFormFile file, string extension)
        {
            using var stream = file.OpenReadStream();
            if (stream.Length < 8) return false;

            var buffer = new byte[8];
            await stream.ReadAsync(buffer, 0, 8);

            return extension switch
            {
                ".jpg" or ".jpeg" => buffer[0] == 0xFF && buffer[1] == 0xD8 && buffer[2] == 0xFF,
                ".png" => buffer[0] == 0x89 && buffer[1] == 0x50 && buffer[2] == 0x4E && buffer[3] == 0x47 &&
                          buffer[4] == 0x0D && buffer[5] == 0x0A && buffer[6] == 0x1A && buffer[7] == 0x0A,
                ".mp4" => buffer[4] == 0x66 && buffer[5] == 0x74 && buffer[6] == 0x79 && buffer[7] == 0x70, // "ftyp"
                ".mkv" => buffer[0] == 0x1A && buffer[1] == 0x45 && buffer[2] == 0xDF && buffer[3] == 0xA3,
                _ => false
            };
        }
    }
}
