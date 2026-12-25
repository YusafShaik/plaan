package com.mandren;

import org.junit.jupiter.api.Test;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class LinearPdfTests {

    @Test
    void buildsSalesInvoiceStylePdfWithRupeeFormattingAndTotals() {
        byte[] pdf = LinearPdfBuilder.create("Sales Invoice", "INV-2026-0042", "Acme Manufacturing Corp")
                .subtitle("Accounts Receivable & Tax Invoice")
                .orgMeta("India")
                .status("PARTIALLY_PAID")
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Invoice Date", LinearPdfBuilder.formatDate(LocalDate.of(2026, 11, 28))),
                        LinearPdfBuilder.MetaField.mono("Payment Due", LinearPdfBuilder.formatDate(LocalDate.of(2026, 12, 28))),
                        LinearPdfBuilder.MetaField.mono("Sales Order", "SO-2026-0018"),
                        LinearPdfBuilder.MetaField.mono("Dispatch Ref", "DISP-2026-0021")
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Bill To",
                                "Apex Industrial Components Pvt Ltd (CUST-014)",
                                "Tax ID: 29AABCA1234F1Z5",
                                "Attn: Rajesh Nair",
                                "ap@apexindustrial.in",
                                "+91 98450 11223",
                                "Plot 42, Peenya Industrial Area Phase II, Bengaluru 560058"
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Ship To & Terms",
                                "Unit 3 Assembly Plant, Hosur Road, Bengaluru 560099",
                                "Customer PO: PO-APEX-8891",
                                "Document Status: Posted",
                                "Payment Status: Partially Paid"
                        )
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 6f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 42f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("UOM", 10f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 12f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("UNIT PRICE", 15f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("AMOUNT", 15f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            writer.addRow(
                                    LinearPdfBuilder.muted("1"),
                                    LinearPdfBuilder.item("Precision CNC Turned Shaft (SS316)", "RM-SS316-01"),
                                    LinearPdfBuilder.mono("NOS"),
                                    LinearPdfBuilder.num(LinearPdfBuilder.formatQty(new BigDecimal("120.000"))),
                                    LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(new BigDecimal("1450.00"), "INR")),
                                    LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(new BigDecimal("174000.00"), "INR"))
                            );
                            writer.addRow(
                                    LinearPdfBuilder.muted("2"),
                                    LinearPdfBuilder.item("Flanged Housing Casting (AlSi10Mg)", "FG-AL-204"),
                                    LinearPdfBuilder.mono("PCS"),
                                    LinearPdfBuilder.num(LinearPdfBuilder.formatQty(new BigDecimal("40.000"))),
                                    LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(new BigDecimal("3200.50"), "INR")),
                                    LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(new BigDecimal("128020.00"), "INR"))
                            );
                        }
                )
                .notesAndTotals(
                        "Invoice Notes",
                        "Payment via NEFT/RTGS within 30 days. Quote INV-2026-0042 on remittance.",
                        LinearPdfBuilder.TotalLine.row("Subtotal", LinearPdfBuilder.formatMoney(new BigDecimal("302020.00"), "INR")),
                        LinearPdfBuilder.TotalLine.row("Tax Amount", LinearPdfBuilder.formatMoney(new BigDecimal("54363.60"), "INR")),
                        LinearPdfBuilder.TotalLine.bold("Invoice Total", LinearPdfBuilder.formatMoney(new BigDecimal("356383.60"), "INR")),
                        LinearPdfBuilder.TotalLine.row("Amount Received", LinearPdfBuilder.formatMoney(new BigDecimal("150000.00"), "INR")),
                        LinearPdfBuilder.TotalLine.grandTotal("Balance Due (INR)", LinearPdfBuilder.formatMoney(new BigDecimal("206383.60"), "INR"))
                )
                .signatures("Prepared By", "Authorized Signatory")
                .build();

        assertNotNull(pdf);
        assertTrue(pdf.length > 3000, "Generated PDF should embed fonts and layout");
        assertEquals("%PDF-", new String(pdf, 0, 5, StandardCharsets.US_ASCII));
    }

    @Test
    void buildsQcAndJobTravelerVariantsSafely() {
        byte[] pdf = LinearPdfBuilder.create("Incoming Inspection Report", "IQC-2026-0009", "Acme Manufacturing Corp")
                .subtitle("Inbound Quality Gate & Material Disposition")
                .orgMeta("India")
                .status("REJECTED")
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Inspection Date", LinearPdfBuilder.formatDate(LocalDate.of(2026, 11, 28))),
                        LinearPdfBuilder.MetaField.mono("GRN Reference", "GRN-2026-0014"),
                        LinearPdfBuilder.MetaField.mono("Template", "QC-RM-04"),
                        LinearPdfBuilder.MetaField.of("Inspector", "Meera Kulkarni")
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of("Inspected Material & Supplier", "Cold Rolled Steel Coil (RM-CRCA-02)", "Supplier: Bharat Steels Ltd (SUP-008)", "Warehouse: Main Raw Stores (WH-01)"),
                        LinearPdfBuilder.PartyBlock.of("Lot Disposition Summary", "Decision: Rejected", "Received Qty: 500 KG", "Accepted Qty: 0 KG", "Rejected Qty: 500 KG")
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 6f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("PARAMETER", 32f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("ACCEPTANCE CRITERIA", 44f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("RESULT", 18f, LinearPdfBuilder.Align.CENTER)
                        ),
                        writer -> {
                            writer.addRow(
                                    LinearPdfBuilder.muted("1"),
                                    LinearPdfBuilder.bold("Sheet Thickness"),
                                    LinearPdfBuilder.text("1.50 mm +/- 0.05 mm"),
                                    LinearPdfBuilder.pill("PASS")
                            );
                            writer.addRow(
                                    LinearPdfBuilder.muted("2"),
                                    LinearPdfBuilder.bold("Surface Corrosion Check"),
                                    LinearPdfBuilder.text("Zero rust spots or edge pitting"),
                                    LinearPdfBuilder.pill("FAIL")
                            );
                        }
                )
                .notes("Inspection Remarks", "Wet transit damage observed on outer wraps; lot quarantined.")
                .signatures("QC Inspector", "Quality Manager Approval")
                .build();

        assertEquals("%PDF-", new String(pdf, 0, 5, StandardCharsets.US_ASCII));
    }
}
