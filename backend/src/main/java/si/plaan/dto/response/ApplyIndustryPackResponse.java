package si.plaan.dto.response;

public record ApplyIndustryPackResponse(
    String packId,
    String packLabel,
    String flowPreset,
    int fieldsCreated,
    int fieldsSkipped,
    int metricsCreated,
    int metricsSkipped,
    OrganizationConfigResponse config
) {}
