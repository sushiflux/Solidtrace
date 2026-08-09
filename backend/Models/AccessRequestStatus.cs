using System.Text.Json.Serialization;

namespace Solidtrace.Backend.Models
{
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum AccessRequestStatus
    {
        Pending,
        Approved,
        Rejected
    }
}
