package si.plaan.dto.request;

import jakarta.validation.constraints.NotBlank;

public record UpdateWorkCenterRequest(
    @NotBlank String name,
    String description
) {}
