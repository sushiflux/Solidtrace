using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Solidtrace.Backend.Controllers
{
    // Kein rollen- oder projektbezogener Check hier - Upload allein ist unkritisch (Datei landet
    // nur unter einem zufaelligen Dateinamen im uploads-Ordner). Die eigentliche Durchsetzung
    // passiert projektbezogen in ProjectsController.CreateRevision, wenn die URL tatsaechlich
    // einer Revision zugeordnet wird.
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class MediaController : ControllerBase
    {
        private readonly IWebHostEnvironment _env;

        public MediaController(IWebHostEnvironment env)
        {
            _env = env;
        }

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

            var uploadsFolder = Path.Combine(_env.WebRootPath, "uploads");
            if (!Directory.Exists(uploadsFolder))
                Directory.CreateDirectory(uploadsFolder);

            var uniqueFileName = $"{Guid.NewGuid()}{extension}";
            var filePath = Path.Combine(uploadsFolder, uniqueFileName);

            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var fileUrl = $"/uploads/{uniqueFileName}";
            var mediaType = (extension == ".mp4" || extension == ".mkv") ? "Video" : "Image";

            return Ok(new { url = fileUrl, mediaType = mediaType, originalName = file.FileName });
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
