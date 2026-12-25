package com.mandren.dto.request;

import java.time.LocalDate;

public record CloneBomRevisionRequest(
        String revision,
        LocalDate effectiveFrom,
        String notes
) {}
