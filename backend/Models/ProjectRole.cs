using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    // Projektbezogene Rolle - unabhaengig von der globalen Identity-Rolle (Admin/Editor/Viewer/Auditor).
    // Viewer darf ein Projekt nur lesen, Editor zusaetzlich neue Revisionen anlegen/ersetzen.
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum ProjectRole
    {
        Viewer,
        Editor
    }
}
