package com.mandren.dto.response;

import com.mandren.entity.GlAccountType;

public record GlAccountResponse(
        Long id,
        String accountCode,
        String name,
        GlAccountType accountType,
        String subType,
        Long parentId,
        String systemCode,
        String tallyLedgerName,
        boolean active
) {}
