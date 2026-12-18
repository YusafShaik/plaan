package si.plaan.dto.request;

import si.plaan.entity.NcrStatus;

public record UpdateNcrCapaRequest(
        String rootCause,
        String correctiveAction,
        String preventiveAction,
        Long ownerId,
        String ownerName,
        NcrStatus status
) {}
