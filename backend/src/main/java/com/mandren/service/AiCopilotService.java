package com.mandren.service;

import java.util.List;

public interface AiCopilotService {

    record CitedRecord(
            String type,
            String reference,
            String metric,
            String detail,
            String navTab
    ) {}

    record CopilotAnswer(
            String question,
            String summary,
            List<CitedRecord> citations
    ) {}

    record AnomalyAlert(
            String id,
            String category,
            String severity,
            String title,
            String detail,
            String reference,
            String navTab
    ) {}

    CopilotAnswer query(Long orgId, String question);

    List<AnomalyAlert> detectAnomalies(Long orgId);
}
