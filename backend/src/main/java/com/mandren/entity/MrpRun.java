package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "mrp_runs",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_mrp_runs_org_number", columnNames = {"organization_id", "run_number"})
    }
)
public class MrpRun extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "run_number", nullable = false, length = 50)
    private String runNumber;

    @Builder.Default
    @Column(name = "run_date", nullable = false)
    private LocalDateTime runDate = LocalDateTime.now();

    @Builder.Default
    @Column(name = "horizon_days", nullable = false)
    private Integer horizonDays = 30;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private MrpRunStatus status = MrpRunStatus.COMPLETED;

    @Column(name = "triggered_by", length = 120)
    private String triggeredBy;

    @Builder.Default
    @Column(name = "total_items_evaluated", nullable = false)
    private int totalItemsEvaluated = 0;

    @Builder.Default
    @Column(name = "purchase_suggestions_count", nullable = false)
    private int purchaseSuggestionsCount = 0;

    @Builder.Default
    @Column(name = "production_suggestions_count", nullable = false)
    private int productionSuggestionsCount = 0;

    @Builder.Default
    @OneToMany(mappedBy = "mrpRun", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<MrpSuggestion> suggestions = new ArrayList<>();

    public void addSuggestion(MrpSuggestion suggestion) {
        suggestions.add(suggestion);
        suggestion.setMrpRun(this);
    }
}
