package com.mandren.dto.request;

import com.mandren.entity.NcrStatus;

public record UpdateNcrCapaRequest(
        String rootCause,
        String correctiveAction,
        String preventiveAction,
        Long ownerId,
        String ownerName,
        NcrStatus status
) {}
