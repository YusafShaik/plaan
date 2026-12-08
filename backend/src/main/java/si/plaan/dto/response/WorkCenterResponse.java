package si.plaan.dto.response;

import java.time.LocalDateTime;

public record WorkCenterResponse(
    Long id,
    String code,
    String name,
    String description,
    boolean active,
    LocalDateTime createdAt
) {}
