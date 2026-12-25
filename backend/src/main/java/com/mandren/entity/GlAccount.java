package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "gl_accounts",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_gl_acct_org_code", columnNames = {"organization_id", "account_code"})
    }
)
public class GlAccount extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "account_code", nullable = false, length = 30)
    private String accountCode;

    @Column(nullable = false, length = 150)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "account_type", nullable = false, length = 20)
    private GlAccountType accountType;

    @Column(name = "sub_type", length = 40)
    private String subType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private GlAccount parent;

    @Column(name = "system_code", length = 40)
    private String systemCode;

    @Column(name = "tally_ledger_name", length = 150)
    private String tallyLedgerName;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;
}
