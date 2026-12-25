package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "work_center_calendars")
public class WorkCenterCalendar extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "work_center_id")
    private WorkCenter workCenter;

    @Enumerated(EnumType.STRING)
    @Column(name = "entry_type", nullable = false, length = 30)
    @Builder.Default
    private WorkCenterCalendarEntryType entryType = WorkCenterCalendarEntryType.MAINTENANCE_BLACKOUT;

    @Column(nullable = false, length = 150)
    private String title;

    @Column(name = "start_at", nullable = false)
    private LocalDateTime startAt;

    @Column(name = "end_at", nullable = false)
    private LocalDateTime endAt;

    @Builder.Default
    @Column(name = "workday_start_hour", nullable = false)
    private Integer workdayStartHour = 8;

    @Builder.Default
    @Column(name = "workday_end_hour", nullable = false)
    private Integer workdayEndHour = 17;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;
}
