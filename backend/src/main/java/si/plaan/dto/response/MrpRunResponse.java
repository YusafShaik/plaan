package si.plaan.dto.response;

import si.plaan.entity.MrpRunStatus;

import java.time.LocalDateTime;
import java.util.List;

public record MrpRunResponse(
        Long id,
        String runNumber,
        LocalDateTime runDate,
        Integer horizonDays,
        MrpRunStatus status,
        String triggeredBy,
        int totalItemsEvaluated,
        int purchaseSuggestionsCount,
        int productionSuggestionsCount,
        List<MrpSuggestionResponse> suggestions
) {}
