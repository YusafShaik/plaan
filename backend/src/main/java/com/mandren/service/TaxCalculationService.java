package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import com.mandren.dto.response.HsnTaxSummaryResponse;
import com.mandren.entity.GstHeaderTotals;
import com.mandren.entity.Item;
import com.mandren.entity.OrganizationConfig;
import com.mandren.entity.TaxableLineEntity;
import com.mandren.repository.OrganizationConfigRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Centralized server-side India GST & HSN calculation engine for Orders, Invoices, and Credit Notes.
 * Line discounts always reduce taxable value before GST; IGST vs CGST/SGST splits from org vs party state code.
 */
@Service
@RequiredArgsConstructor
public class TaxCalculationService {

    public static final String MODE_INTRASTATE = "INTRASTATE";
    public static final String MODE_INTERSTATE = "INTERSTATE";
    public static final String MODE_ASSUMED_INTRASTATE = "ASSUMED_INTRASTATE";

    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final BigDecimal TWO = new BigDecimal("2");
    private static final Pattern STATE_CODE_PREFIX = Pattern.compile("^(\\d{2})");

    private final OrganizationConfigRepository organizationConfigRepository;

    public record OrgTaxContext(
            boolean taxEnabled,
            String orgGstin,
            BigDecimal defaultGstPercent,
            String gstMode
    ) {}

    public record LineCalculation(
            String hsnCode,
            BigDecimal grossAmount,
            BigDecimal discountPercent,
            BigDecimal discountAmount,
            BigDecimal taxableAmount,
            BigDecimal gstPercent,
            BigDecimal cgstAmount,
            BigDecimal sgstAmount,
            BigDecimal igstAmount,
            BigDecimal taxAmount,
            BigDecimal lineTotal
    ) {}

    public OrgTaxContext resolveContext(Long orgId, String partyGstinOrTaxId) {
        OrganizationConfig config = orgId != null
                ? organizationConfigRepository.findByOrganizationId(orgId).orElse(null)
                : null;
        OrganizationConfig.WorkspaceSettings ws = config != null ? config.getWorkspaceSettings() : null;

        boolean taxEnabled = ws != null && ws.isTaxEnabled();
        String orgGstin = ws != null ? ws.getGstin() : null;
        BigDecimal orgDefaultGst = (ws != null && ws.getDefaultGstPercent() != null)
                ? BigDecimal.valueOf(ws.getDefaultGstPercent()).setScale(2, RoundingMode.HALF_UP)
                : null;

        String gstMode = resolveGstMode(orgGstin, partyGstinOrTaxId);
        return new OrgTaxContext(taxEnabled, orgGstin, orgDefaultGst, gstMode);
    }

    public static String extractStateCode(String gstin) {
        if (gstin == null) return null;
        String clean = gstin.trim().toUpperCase(Locale.ROOT);
        Matcher m = STATE_CODE_PREFIX.matcher(clean);
        return m.find() ? m.group(1) : null;
    }

    public static String resolveGstMode(String orgGstin, String partyGstin) {
        String orgState = extractStateCode(orgGstin);
        String partyState = extractStateCode(partyGstin);
        if (orgState == null || partyState == null) {
            return MODE_ASSUMED_INTRASTATE;
        }
        return orgState.equals(partyState) ? MODE_INTRASTATE : MODE_INTERSTATE;
    }

    /**
     * Resolves effective GST% cleanly: explicit request > item default > org workspace default (when enabled) > 0.
     */
    public BigDecimal resolveEffectiveGstPercent(BigDecimal requestedGstPercent, Item item, OrgTaxContext ctx) {
        BigDecimal raw = requestedGstPercent;
        if (raw == null && item != null && item.getDefaultGstPercent() != null) {
            raw = item.getDefaultGstPercent();
        }
        if (raw == null && ctx != null && ctx.taxEnabled() && ctx.defaultGstPercent() != null) {
            raw = ctx.defaultGstPercent();
        }
        if (raw == null) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        validateRate(raw, "GST %");
        return raw.setScale(2, RoundingMode.HALF_UP);
    }

    public String resolveHsnCode(String requestedHsnCode, Item item) {
        if (requestedHsnCode != null && !requestedHsnCode.trim().isBlank()) {
            return requestedHsnCode.trim().toUpperCase(Locale.ROOT);
        }
        if (item != null && item.getHsnCode() != null && !item.getHsnCode().trim().isBlank()) {
            return item.getHsnCode().trim().toUpperCase(Locale.ROOT);
        }
        return null;
    }

    public LineCalculation computeLine(
            String hsnCode,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal discountPercent,
            BigDecimal discountAmount,
            BigDecimal gstPercent,
            String gstMode
    ) {
        BigDecimal safeQty = quantity != null ? quantity : BigDecimal.ZERO;
        BigDecimal safePrice = (unitPrice != null ? unitPrice : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal gross = safeQty.multiply(safePrice).setScale(2, RoundingMode.HALF_UP);

        BigDecimal resolvedDiscPct;
        BigDecimal resolvedDiscAmt;
        if (discountPercent != null && discountPercent.compareTo(BigDecimal.ZERO) > 0) {
            validateRate(discountPercent, "Discount %");
            resolvedDiscPct = discountPercent.setScale(2, RoundingMode.HALF_UP);
            resolvedDiscAmt = gross.multiply(resolvedDiscPct)
                    .divide(HUNDRED, 2, RoundingMode.HALF_UP)
                    .min(gross);
        } else if (discountAmount != null && discountAmount.compareTo(BigDecimal.ZERO) > 0) {
            resolvedDiscAmt = discountAmount.setScale(2, RoundingMode.HALF_UP);
            if (resolvedDiscAmt.compareTo(gross) > 0) {
                throw new IllegalArgumentException("Line discount amount cannot exceed gross line amount");
            }
            resolvedDiscPct = gross.compareTo(BigDecimal.ZERO) > 0
                    ? resolvedDiscAmt.multiply(HUNDRED).divide(gross, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        } else {
            if ((discountPercent != null && discountPercent.compareTo(BigDecimal.ZERO) < 0)
                    || (discountAmount != null && discountAmount.compareTo(BigDecimal.ZERO) < 0)) {
                throw new IllegalArgumentException("Discount cannot be negative");
            }
            resolvedDiscPct = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            resolvedDiscAmt = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal taxable = gross.subtract(resolvedDiscAmt).setScale(2, RoundingMode.HALF_UP);
        BigDecimal safeGst = gstPercent != null ? gstPercent.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        validateRate(safeGst, "GST %");

        BigDecimal lineTax = taxable.multiply(safeGst).divide(HUNDRED, 2, RoundingMode.HALF_UP);
        BigDecimal cgst;
        BigDecimal sgst;
        BigDecimal igst;
        if (MODE_INTERSTATE.equals(gstMode)) {
            cgst = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            sgst = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            igst = lineTax;
        } else {
            cgst = lineTax.divide(TWO, 2, RoundingMode.HALF_UP);
            sgst = lineTax.subtract(cgst).setScale(2, RoundingMode.HALF_UP);
            igst = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal lineTotal = taxable.add(lineTax).setScale(2, RoundingMode.HALF_UP);
        return new LineCalculation(
                hsnCode,
                gross,
                resolvedDiscPct,
                resolvedDiscAmt,
                taxable,
                safeGst,
                cgst,
                sgst,
                igst,
                lineTax,
                lineTotal
        );
    }

    public static void applyToLine(TaxableLineEntity entity, LineCalculation calc) {
        entity.setHsnCode(calc.hsnCode());
        entity.setGstPercent(calc.gstPercent());
        entity.setDiscountPercent(calc.discountPercent());
        entity.setDiscountAmount(calc.discountAmount());
        entity.setTaxableAmount(calc.taxableAmount());
        entity.setCgstAmount(calc.cgstAmount());
        entity.setSgstAmount(calc.sgstAmount());
        entity.setIgstAmount(calc.igstAmount());
        entity.setLineTotal(calc.lineTotal());
    }

    public GstHeaderTotals aggregateHeaderTotals(List<? extends TaxableLineEntity> lines, String gstMode) {
        BigDecimal discount = BigDecimal.ZERO;
        BigDecimal cgst = BigDecimal.ZERO;
        BigDecimal sgst = BigDecimal.ZERO;
        BigDecimal igst = BigDecimal.ZERO;
        for (TaxableLineEntity line : lines) {
            if (line.getDiscountAmount() != null) discount = discount.add(line.getDiscountAmount());
            if (line.getCgstAmount() != null) cgst = cgst.add(line.getCgstAmount());
            if (line.getSgstAmount() != null) sgst = sgst.add(line.getSgstAmount());
            if (line.getIgstAmount() != null) igst = igst.add(line.getIgstAmount());
        }
        return GstHeaderTotals.builder()
                .discountAmount(discount.setScale(2, RoundingMode.HALF_UP))
                .cgstAmount(cgst.setScale(2, RoundingMode.HALF_UP))
                .sgstAmount(sgst.setScale(2, RoundingMode.HALF_UP))
                .igstAmount(igst.setScale(2, RoundingMode.HALF_UP))
                .gstMode(gstMode)
                .build();
    }

    /**
     * When neither org tax nor any line GST slab is enabled, permits legacy flat header taxAmount fallback
     * so non-GST tenants/tests keep exact prior behavior; otherwise server-computed line tax strictly rules.
     */
    public static boolean shouldApplyServerLineTax(OrgTaxContext ctx, List<? extends TaxableLineEntity> lines) {
        if (ctx != null && ctx.taxEnabled()) {
            return true;
        }
        if (lines == null) {
            return false;
        }
        return lines.stream().anyMatch(l -> l.getGstPercent() != null && l.getGstPercent().compareTo(BigDecimal.ZERO) > 0);
    }

    public static GstHeaderTotals splitLegacyFlatTax(BigDecimal flatTax, String gstMode, BigDecimal discountTotal) {
        BigDecimal safeTax = (flatTax != null ? flatTax : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal cgst;
        BigDecimal sgst;
        BigDecimal igst;
        if (MODE_INTERSTATE.equals(gstMode)) {
            cgst = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            sgst = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            igst = safeTax;
        } else {
            cgst = safeTax.divide(TWO, 2, RoundingMode.HALF_UP);
            sgst = safeTax.subtract(cgst).setScale(2, RoundingMode.HALF_UP);
            igst = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        return GstHeaderTotals.builder()
                .discountAmount((discountTotal != null ? discountTotal : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP))
                .cgstAmount(cgst)
                .sgstAmount(sgst)
                .igstAmount(igst)
                .gstMode(gstMode)
                .build();
    }

    public List<HsnTaxSummaryResponse> summarizeByHsn(List<? extends TaxableLineEntity> lines) {
        if (lines == null || lines.isEmpty()) {
            return List.of();
        }
        record Key(String hsn, BigDecimal gstPercent) {}
        Map<Key, BigDecimal[]> buckets = new LinkedHashMap<>();

        for (TaxableLineEntity line : lines) {
            String hsn = (line.getHsnCode() != null && !line.getHsnCode().isBlank())
                    ? line.getHsnCode().trim()
                    : "—";
            BigDecimal rate = (line.getGstPercent() != null ? line.getGstPercent() : BigDecimal.ZERO)
                    .setScale(2, RoundingMode.HALF_UP);
            Key key = new Key(hsn, rate);
            BigDecimal[] sums = buckets.computeIfAbsent(key, k -> new BigDecimal[]{
                    BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO
            });
            sums[0] = sums[0].add(orZero(line.getTaxableAmount()));
            sums[1] = sums[1].add(orZero(line.getCgstAmount()));
            sums[2] = sums[2].add(orZero(line.getSgstAmount()));
            sums[3] = sums[3].add(orZero(line.getIgstAmount()));
        }

        List<HsnTaxSummaryResponse> out = new ArrayList<>();
        buckets.entrySet().stream()
                .sorted(Comparator
                        .<Map.Entry<Key, BigDecimal[]>, String>comparing(e -> e.getKey().hsn())
                        .thenComparing(e -> e.getKey().gstPercent()))
                .forEach(entry -> {
                    BigDecimal[] s = entry.getValue();
                    BigDecimal taxable = s[0].setScale(2, RoundingMode.HALF_UP);
                    BigDecimal cgst = s[1].setScale(2, RoundingMode.HALF_UP);
                    BigDecimal sgst = s[2].setScale(2, RoundingMode.HALF_UP);
                    BigDecimal igst = s[3].setScale(2, RoundingMode.HALF_UP);
                    BigDecimal totalTax = cgst.add(sgst).add(igst).setScale(2, RoundingMode.HALF_UP);
                    out.add(new HsnTaxSummaryResponse(
                            entry.getKey().hsn(),
                            entry.getKey().gstPercent(),
                            taxable,
                            cgst,
                            sgst,
                            igst,
                            totalTax
                    ));
                });
        return out;
    }

    private static BigDecimal orZero(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private static void validateRate(BigDecimal rate, String label) {
        if (rate.compareTo(BigDecimal.ZERO) < 0 || rate.compareTo(HUNDRED) > 0) {
            throw new IllegalArgumentException(label + " must be between 0 and 100");
        }
    }
}
