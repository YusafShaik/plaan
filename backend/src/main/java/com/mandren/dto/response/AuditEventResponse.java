package com.mandren.dto.response;

import java.time.LocalDateTime;
import java.util.Map;

public record AuditEventResponse(
    Long id,
    Long actorUserId,
    String actorEmail,
    String module,
    String entityType,
    Long entityId,
    String entityCode,
    String action,
    String summary,
    Map<String, Object> beforeJson,
    Map<String, Object> afterJson,
    LocalDateTime createdAt
) {}
