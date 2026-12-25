package com.mandren.dto.request;

import java.time.LocalDate;

public record CalculateInterestRequest(
    LocalDate asOfDate,
    String notes
) {}
