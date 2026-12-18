package si.plaan.dto.response;

import si.plaan.entity.GlAccountType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record TrialBalanceResponse(
        LocalDate fromDate,
        LocalDate toDate,
        List<Row> rows,
        BigDecimal totalDebit,
        BigDecimal totalCredit,
        BigDecimal netDifference
) {
    public record Row(
            Long accountId,
            String accountCode,
            String accountName,
            GlAccountType accountType,
            BigDecimal debit,
            BigDecimal credit,
            BigDecimal netBalance
    ) {}
}
