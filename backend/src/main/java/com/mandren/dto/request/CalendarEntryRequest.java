package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.WorkCenterCalendarEntryType;

import java.time.LocalDateTime;

public record CalendarEntryRequest(
        Long workCenterId,
        @NotNull(message = "Entry type is required")
        WorkCenterCalendarEntryType entryType,
        @NotBlank(message = "Title is required")
        String title,
        @NotNull(message = "Start timestamp is required")
        LocalDateTime startAt,
        @NotNull(message = "End timestamp is required")
        LocalDateTime endAt,
        Integer workdayStartHour,
        Integer workdayEndHour
) {}
