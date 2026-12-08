package si.plaan.dto.request;

import jakarta.validation.constraints.NotBlank;

public record CreateWorkCenterRequest(
    String code,
    @NotBlank String name,
    String description
) {}
