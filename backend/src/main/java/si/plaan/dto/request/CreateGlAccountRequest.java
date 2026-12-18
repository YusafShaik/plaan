package si.plaan.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import si.plaan.entity.GlAccountType;

public record CreateGlAccountRequest(
        @NotBlank String accountCode,
        @NotBlank String name,
        @NotNull GlAccountType accountType,
        String subType,
        Long parentId,
        String tallyLedgerName
) {}
