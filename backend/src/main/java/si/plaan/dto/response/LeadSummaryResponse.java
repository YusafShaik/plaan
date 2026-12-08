package si.plaan.dto.response;

import java.math.BigDecimal;

public record LeadSummaryResponse(
    long openLeads,
    long dueTodayOrOverdue,
    long overdueFollowUps,
    BigDecimal openPipelineValue
) {}
