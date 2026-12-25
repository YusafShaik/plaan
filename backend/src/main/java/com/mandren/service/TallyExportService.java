package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.JournalEntry;
import com.mandren.entity.JournalLine;
import com.mandren.entity.Organization;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.JournalEntryRepository;
import com.mandren.repository.OrganizationRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

/** Generates Tally Prime compatible XML vouchers for DayBook import with GST ledgers intact. */
@Service
@RequiredArgsConstructor
public class TallyExportService {

    private static final DateTimeFormatter TALLY_DATE = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final JournalEntryRepository journalRepository;
    private final OrganizationRepository organizationRepository;

    @Transactional(readOnly = true)
    public String exportVouchersXml(Long orgId, LocalDate from, LocalDate to) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        LocalDate effFrom = from != null ? from : LocalDate.now().withDayOfMonth(1);
        LocalDate effTo = to != null ? to : LocalDate.now();

        List<JournalEntry> entries = journalRepository
                .findByOrganizationIdAndEntryDateBetweenOrderByEntryDateDescIdDesc(orgId, effFrom, effTo);

        StringBuilder xml = new StringBuilder();
        xml.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        xml.append("<ENVELOPE>\n");
        xml.append("  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>\n");
        xml.append("  <BODY>\n");
        xml.append("    <IMPORTDATA>\n");
        xml.append("      <REQUESTDESC>\n");
        xml.append("        <REPORTNAME>Vouchers</REPORTNAME>\n");
        xml.append("        <STATICVARIABLES>\n");
        xml.append("          <SVCURRENTCOMPANY>").append(esc(org.getName())).append("</SVCURRENTCOMPANY>\n");
        xml.append("        </STATICVARIABLES>\n");
        xml.append("      </REQUESTDESC>\n");
        xml.append("      <REQUESTDATA>\n");

        for (JournalEntry jv : entries) {
            String vchType = jv.getVoucherType() != null ? jv.getVoucherType() : "Journal";
            String vchNum = jv.getSourceRefNumber() != null ? jv.getSourceRefNumber() : jv.getEntryNumber();
            String dateStr = TALLY_DATE.format(jv.getEntryDate());
            String partyLedger = jv.getLines().stream()
                    .map(JournalLine::getPartyName)
                    .filter(p -> p != null && !p.isBlank())
                    .findFirst()
                    .orElse(null);

            xml.append("        <TALLYMESSAGE xmlns:UDF=\"TallyUDF\">\n");
            xml.append("          <VOUCHER VCHTYPE=\"").append(esc(vchType)).append("\" ACTION=\"Create\">\n");
            xml.append("            <DATE>").append(dateStr).append("</DATE>\n");
            xml.append("            <VOUCHERTYPENAME>").append(esc(vchType)).append("</VOUCHERTYPENAME>\n");
            xml.append("            <VOUCHERNUMBER>").append(esc(vchNum)).append("</VOUCHERNUMBER>\n");
            if (partyLedger != null) {
                xml.append("            <PARTYLEDGERNAME>").append(esc(partyLedger)).append("</PARTYLEDGERNAME>\n");
            }
            if (jv.getNarration() != null && !jv.getNarration().isBlank()) {
                xml.append("            <NARRATION>").append(esc(jv.getNarration())).append("</NARRATION>\n");
            }

            for (JournalLine line : jv.getLines()) {
                boolean isDebit = line.getDebitAmount().compareTo(BigDecimal.ZERO) > 0;
                BigDecimal absAmt = (isDebit ? line.getDebitAmount() : line.getCreditAmount())
                        .setScale(2, RoundingMode.HALF_UP);
                // Tally Prime XML convention: Debit amounts are negative with ISDEEMEDPOSITIVE=Yes
                String signedAmt = (isDebit ? "-" : "") + absAmt.toPlainString();
                String ledgerName = (line.getPartyName() != null && !line.getPartyName().isBlank()
                        && ("AR".equals(line.getGlAccount().getSystemCode()) || "AP".equals(line.getGlAccount().getSystemCode())))
                        ? line.getPartyName()
                        : (line.getGlAccount().getTallyLedgerName() != null && !line.getGlAccount().getTallyLedgerName().isBlank()
                                ? line.getGlAccount().getTallyLedgerName()
                                : line.getGlAccount().getName());

                xml.append("            <ALLLEDGERENTRIES.LIST>\n");
                xml.append("              <LEDGERNAME>").append(esc(ledgerName)).append("</LEDGERNAME>\n");
                xml.append("              <ISDEEMEDPOSITIVE>").append(isDebit ? "Yes" : "No").append("</ISDEEMEDPOSITIVE>\n");
                xml.append("              <AMOUNT>").append(signedAmt).append("</AMOUNT>\n");
                xml.append("            </ALLLEDGERENTRIES.LIST>\n");
            }

            xml.append("          </VOUCHER>\n");
            xml.append("        </TALLYMESSAGE>\n");
        }

        xml.append("      </REQUESTDATA>\n");
        xml.append("    </IMPORTDATA>\n");
        xml.append("  </BODY>\n");
        xml.append("</ENVELOPE>\n");
        return xml.toString();
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }
}
