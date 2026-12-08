package si.plaan.dto.response;

public record IndustryPackSummaryResponse(
    String id,
    String label,
    String description,
    String flowPreset,
    int fieldCount,
    int metricCount
) {}
