package si.plaan.dto.response;

import si.plaan.entity.GlAccountType;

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
