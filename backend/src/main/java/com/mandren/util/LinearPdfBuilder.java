package com.mandren.util;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.BaseFont;
import com.lowagie.text.pdf.ColumnText;
import com.lowagie.text.pdf.PdfContentByte;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPCellEvent;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfPageEventHelper;
import com.lowagie.text.pdf.PdfTemplate;
import com.lowagie.text.pdf.PdfWriter;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Consumer;
import com.mandren.entity.OrganizationConfig;

/**
 * Shared Mercury Print/PDF builder for all Mandren external, floor, and audit documents
 * (pure white sheet, #272735 ink, #e4e4ea hairlines, #5266eb accent, Inter sans typography).
 */
public final class LinearPdfBuilder {

    public enum Align {
        LEFT(Element.ALIGN_LEFT),
        CENTER(Element.ALIGN_CENTER),
        RIGHT(Element.ALIGN_RIGHT);

        final int pdfAlign;

        Align(int pdfAlign) {
            this.pdfAlign = pdfAlign;
        }
    }

    public enum StatusTone {
        NEUTRAL(new Color(242, 244, 247), new Color(62, 68, 80), new Color(208, 212, 220)),
        BRAND(new Color(238, 240, 251), new Color(71, 82, 184), new Color(201, 205, 242)),
        SUCCESS(new Color(234, 246, 237), new Color(27, 122, 50), new Color(184, 226, 194)),
        WARNING(new Color(254, 246, 230), new Color(161, 98, 7), new Color(245, 216, 154)),
        DESTRUCTIVE(new Color(253, 236, 236), new Color(185, 28, 28), new Color(245, 194, 194));

        final Color bg;
        final Color fg;
        final Color border;

        StatusTone(Color bg, Color fg, Color border) {
            this.bg = bg;
            this.fg = fg;
            this.border = border;
        }
    }

    public record MetaField(String label, String value, boolean mono) {
        public static MetaField of(String label, String value) {
            return new MetaField(label, value != null && !value.isBlank() ? value : "—", false);
        }

        public static MetaField mono(String label, String value) {
            return new MetaField(label, value != null && !value.isBlank() ? value : "—", true);
        }
    }

    public record PartyBlock(String eyebrow, String title, List<String> lines) {
        public static PartyBlock of(String eyebrow, String title, String... rawLines) {
            List<String> clean = new ArrayList<>();
            if (rawLines != null) {
                for (String line : rawLines) {
                    if (line != null && !line.isBlank()) {
                        clean.add(line.trim());
                    }
                }
            }
            return new PartyBlock(eyebrow, title != null ? title : "—", clean);
        }
    }

    public record ColumnSpec(String header, float widthPercent, Align align) {}

    public record TotalLine(String label, String value, boolean emphasis, boolean dividerAbove) {
        public static TotalLine row(String label, String value) {
            return new TotalLine(label, value, false, false);
        }

        public static TotalLine bold(String label, String value) {
            return new TotalLine(label, value, true, false);
        }

        public static TotalLine grandTotal(String label, String value) {
            return new TotalLine(label, value, true, true);
        }
    }

    public interface TableWriter {
        void addRow(Cell... cells);
    }

    public sealed interface Cell permits TextCell, ItemCell, StatusCell {}

    private record TextCell(String text, boolean bold, boolean mono, Color customColor, Align alignOverride) implements Cell {}

    private record ItemCell(String name, String code) implements Cell {}

    private record StatusCell(String label, StatusTone tone) implements Cell {}

    public static Cell text(String value) {
        return new TextCell(value != null && !value.isBlank() ? value : "—", false, false, null, null);
    }

    public static Cell bold(String value) {
        return new TextCell(value != null && !value.isBlank() ? value : "—", true, false, null, null);
    }

    public static Cell mono(String value) {
        return new TextCell(value != null && !value.isBlank() ? value : "—", false, true, null, null);
    }

    public static Cell num(String value) {
        return new TextCell(value != null && !value.isBlank() ? value : "0", false, true, null, Align.RIGHT);
    }

    public static Cell numBold(String value) {
        return new TextCell(value != null && !value.isBlank() ? value : "0", true, true, null, Align.RIGHT);
    }

    public static Cell muted(String value) {
        return new TextCell(value != null && !value.isBlank() ? value : "—", false, false, INK_SUBTLE, null);
    }

    public static Cell item(String name, String code) {
        return new ItemCell(name != null ? name : "—", code);
    }

    public static Cell pill(String rawStatus) {
        return new StatusCell(humanizeStatus(rawStatus), toneForStatus(rawStatus));
    }

    // Mercury Tokens (#ffffff canvas, #fbfcfd surface-1, #e4e4ea hairline, #272735 ink, #5266eb primary)
    private static final Color SURFACE_1 = new Color(251, 252, 253);
    private static final Color HAIRLINE = new Color(228, 228, 234);
    private static final Color HAIRLINE_STRONG = new Color(195, 195, 204);
    private static final Color INK = new Color(39, 39, 53);
    private static final Color INK_MUTED = new Color(54, 54, 68);
    private static final Color INK_SUBTLE = new Color(83, 84, 97);
    private static final Color INK_TERTIARY = new Color(112, 112, 125);
    private static final Color PRIMARY = new Color(82, 102, 235);

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.ENGLISH);

    private static volatile FontPair cachedFonts;

    private record FontPair(
            BaseFont sansRegular,
            BaseFont sansBold,
            BaseFont monoRegular,
            boolean supportsRupeeGlyph
    ) {}

    private static FontPair fonts() {
        FontPair existing = cachedFonts;
        if (existing != null) {
            return existing;
        }
        synchronized (LinearPdfBuilder.class) {
            if (cachedFonts != null) {
                return cachedFonts;
            }
            BaseFont reg = loadFont("/fonts/Inter-Regular.ttf", BaseFont.HELVETICA);
            BaseFont bold = loadFont("/fonts/Inter-SemiBold.ttf", BaseFont.HELVETICA_BOLD);
            boolean hasRupee = reg.charExists('\u20B9') && bold.charExists('\u20B9');
            cachedFonts = new FontPair(reg, bold, reg, hasRupee);
            return cachedFonts;
        }
    }

    private static BaseFont loadFont(String resourcePath, String fallbackName) {
        try (InputStream is = LinearPdfBuilder.class.getResourceAsStream(resourcePath)) {
            if (is != null) {
                byte[] bytes = is.readAllBytes();
                return BaseFont.createFont(resourcePath, BaseFont.IDENTITY_H, BaseFont.EMBEDDED, true, bytes, null);
            }
        } catch (Exception ignored) {
            // Fall through to standard PostScript built-in font
        }
        try {
            return BaseFont.createFont(fallbackName, BaseFont.CP1252, BaseFont.NOT_EMBEDDED);
        } catch (Exception ex) {
            return FontFactory.getFont(fallbackName, 9).getBaseFont();
        }
    }

    private final String docType;
    private final String docNumber;
    private final String orgName;
    private String subtitle;
    private String orgMeta;
    private String rawStatus;
    private final List<Consumer<Document>> sections = new ArrayList<>();
    private final OrganizationConfig.PdfTemplateConfig templateConfig;

    private static final ThreadLocal<Map<String, OrganizationConfig.PdfTemplateConfig>> ACTIVE_TEMPLATES =
            new ThreadLocal<>();

    public static void setActiveTemplates(Map<String, OrganizationConfig.PdfTemplateConfig> templates) {
        if (templates == null || templates.isEmpty()) {
            ACTIVE_TEMPLATES.remove();
        } else {
            ACTIVE_TEMPLATES.set(templates);
        }
    }

    public static void clearActiveTemplates() {
        ACTIVE_TEMPLATES.remove();
    }

    private static String resolveTemplateKey(String docType) {
        if (docType == null) return "DEFAULT";
        return switch (docType.trim()) {
            case "Purchase Order" -> "PURCHASE_ORDER";
            case "Goods Receipt Note" -> "GOODS_RECEIPT";
            case "Production Job Traveler" -> "PRODUCTION_ORDER";
            case "Sales Order" -> "SALES_ORDER";
            case "Delivery Challan / Packing Slip" -> "DISPATCH_ORDER";
            case "Purchase Invoice" -> "PURCHASE_INVOICE";
            case "Sales Invoice" -> "SALES_INVOICE";
            case "Remittance Advice" -> "SUPPLIER_PAYMENT";
            case "Payment Receipt Advice" -> "CUSTOMER_RECEIPT";
            case "Incoming Inspection Report" -> "INCOMING_INSPECTION";
            case "Final QC & Certificate of Analysis" -> "FINISHED_GOODS_INSPECTION";
            case "GST Section 143 Job-Work Challan" -> "SUBCONTRACT_CHALLAN";
            case "Sales Quotation" -> "SALES_QUOTATION";
            case "Inventory Valuation Report" -> "INVENTORY_VALUATION";
            case "Request for Quotation" -> "SUPPLIER_RFQ";
            case "Purchase Debit Note (RTV)" -> "PURCHASE_DEBIT_NOTE";
            default -> "DEFAULT";
        };
    }

    private static OrganizationConfig.PdfTemplateConfig resolveTemplate(String docType) {
        Map<String, OrganizationConfig.PdfTemplateConfig> map = ACTIVE_TEMPLATES.get();
        if (map == null || map.isEmpty()) {
            return OrganizationConfig.PdfTemplateConfig.builder().build();
        }
        String key = resolveTemplateKey(docType);
        OrganizationConfig.PdfTemplateConfig specific = map.get(key);
        if (specific != null) return specific;
        OrganizationConfig.PdfTemplateConfig def = map.get("DEFAULT");
        return def != null ? def : OrganizationConfig.PdfTemplateConfig.builder().build();
    }

    private static Color parseAccentColor(String hex) {
        if (hex == null || !hex.matches("^#[0-9a-fA-F]{6}$")) {
            return new Color(82, 102, 235);
        }
        return Color.decode(hex);
    }

    private final Font fDocTitle;
    private final Font fDocNum;
    private final Font fOrg;
    private final Font fEyebrow;
    private final Font fBody;
    private final Font fBodyBold;
    private final Font fSmall;
    private final Font fMono;
    private final Font fMonoSmall;
    private final Font fTotal;

    private LinearPdfBuilder(String docType, String docNumber, String orgName) {
        this.templateConfig = resolveTemplate(docType);
        String customTitle = templateConfig.getCustomTitle();
        this.docType = (customTitle != null && !customTitle.isBlank()) ? customTitle.trim() : docType;
        this.docNumber = docNumber != null ? docNumber : "";
        this.orgName = orgName != null ? orgName : "Mandren Workspace";

        boolean compact = "COMPACT".equalsIgnoreCase(templateConfig.getDensity())
                || "COMPACT".equalsIgnoreCase(templateConfig.getStylePreset());
        Color effectiveAccent = parseAccentColor(templateConfig.getAccentColor());

        FontPair fp = fonts();
        this.fDocTitle = new Font(fp.sansBold(), compact ? 18f : 21f, Font.NORMAL, INK);
        this.fDocNum = new Font(fp.sansBold(), compact ? 9f : 9.5f, Font.NORMAL, effectiveAccent);
        this.fOrg = new Font(fp.sansBold(), compact ? 9f : 9.5f, Font.NORMAL, INK_SUBTLE);
        this.fEyebrow = new Font(fp.sansRegular(), 7.5f, Font.NORMAL, INK_TERTIARY);
        this.fBody = new Font(fp.sansRegular(), compact ? 8f : 8.5f, Font.NORMAL, INK_MUTED);
        this.fBodyBold = new Font(fp.sansBold(), compact ? 8f : 8.5f, Font.NORMAL, INK);
        this.fSmall = new Font(fp.sansRegular(), 7.5f, Font.NORMAL, INK_TERTIARY);
        this.fMono = new Font(fp.sansRegular(), compact ? 8f : 8.5f, Font.NORMAL, INK_MUTED);
        this.fMonoSmall = new Font(fp.sansRegular(), 7.5f, Font.NORMAL, INK_TERTIARY);
        this.fTotal = new Font(fp.sansBold(), compact ? 9.5f : 10.5f, Font.NORMAL, INK);
    }

    public static LinearPdfBuilder create(String docType, String docNumber, String orgName) {
        return new LinearPdfBuilder(docType, docNumber, orgName);
    }

    public LinearPdfBuilder subtitle(String subtitle) {
        this.subtitle = subtitle;
        return this;
    }

    public LinearPdfBuilder orgMeta(String orgMeta) {
        this.orgMeta = orgMeta;
        return this;
    }

    public LinearPdfBuilder status(String rawStatus) {
        this.rawStatus = rawStatus;
        return this;
    }

    public LinearPdfBuilder metaStrip(MetaField... fields) {
        if (fields == null || fields.length == 0) {
            return this;
        }
        sections.add(doc -> {
            PdfPTable strip = new PdfPTable(fields.length);
            strip.setWidthPercentage(100);
            strip.setSpacingAfter(14f);
            for (int i = 0; i < fields.length; i++) {
                MetaField field = fields[i];
                PdfPCell cell = new PdfPCell();
                cell.setBorder(Rectangle.NO_BORDER);
                cell.setPaddingTop(2f);
                cell.setPaddingBottom(2f);
                cell.setPaddingLeft(i == 0 ? 0f : 8f);
                cell.setPaddingRight(i == fields.length - 1 ? 0f : 8f);

                Paragraph lbl = new Paragraph(field.label(), fSmall);
                lbl.setSpacingAfter(2.5f);
                cell.addElement(lbl);

                Paragraph val = new Paragraph(field.value(), fBodyBold);
                cell.addElement(val);
                strip.addCell(cell);
            }
            doc.add(strip);
        });
        return this;
    }

    public LinearPdfBuilder heroCallout(String headline) {
        if (headline == null || headline.isBlank() || !templateConfig.isShowHeroCallout()) {
            return this;
        }
        sections.add(doc -> {
            Paragraph p = new Paragraph(
                    phraseWithFallback(headline.trim(), new Font(fonts().sansBold(), 13.5f, Font.NORMAL, INK), fBodyBold)
            );
            p.setSpacingBefore(4f);
            p.setSpacingAfter(12f);
            doc.add(p);
        });
        return this;
    }

    public LinearPdfBuilder parties(PartyBlock left, PartyBlock right) {
        sections.add(doc -> {
            PdfPTable grid = new PdfPTable(3);
            grid.setWidthPercentage(100);
            grid.setWidths(new float[]{48f, 4f, 48f});
            grid.setSpacingAfter(14f);

            grid.addCell(buildPartyCell(left));

            PdfPCell spacer = new PdfPCell();
            spacer.setBorder(Rectangle.NO_BORDER);
            grid.addCell(spacer);

            grid.addCell(buildPartyCell(right));
            doc.add(grid);
        });
        return this;
    }

    private PdfPCell buildPartyCell(PartyBlock block) {
        PdfPCell cell = new PdfPCell();
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setPaddingTop(2f);
        cell.setPaddingBottom(2f);
        cell.setPaddingLeft(0f);
        cell.setPaddingRight(4f);

        Paragraph eye = new Paragraph(block.eyebrow(), fSmall);
        eye.setSpacingAfter(3f);
        cell.addElement(eye);

        Paragraph name = new Paragraph(block.title(), new Font(fonts().sansBold(), 9.5f, Font.NORMAL, INK));
        name.setSpacingAfter(2f);
        cell.addElement(name);

        for (String line : block.lines()) {
            Paragraph p = new Paragraph(line, fBody);
            p.setLeading(13f);
            cell.addElement(p);
        }
        return cell;
    }

    public LinearPdfBuilder sectionLabel(String label) {
        if (label == null || label.isBlank()) {
            return this;
        }
        sections.add(doc -> {
            Paragraph p = new Paragraph(formatHeaderLabel(label.trim()), fEyebrow);
            p.setSpacingBefore(2f);
            p.setSpacingAfter(4f);
            doc.add(p);
        });
        return this;
    }

    public LinearPdfBuilder qrCodeBlock(String title, List<String> lines, String qrPayload) {
        if (qrPayload == null || qrPayload.isBlank()) {
            return this;
        }
        sections.add(doc -> {
            PdfPTable grid = new PdfPTable(2);
            grid.setWidthPercentage(100);
            grid.setWidths(new float[]{78f, 22f});
            grid.setSpacingBefore(6f);
            grid.setSpacingAfter(12f);

            PdfPCell textCell = new PdfPCell();
            textCell.setBorder(Rectangle.BOX);
            textCell.setBorderColor(HAIRLINE);
            textCell.setPadding(8f);
            Paragraph header = new Paragraph(formatHeaderLabel(title), fEyebrow);
            header.setSpacingAfter(4f);
            textCell.addElement(header);
            if (lines != null) {
                for (String line : lines) {
                    if (line != null && !line.isBlank()) {
                        Paragraph p = new Paragraph(line, fMono);
                        p.setLeading(12f);
                        textCell.addElement(p);
                    }
                }
            }
            grid.addCell(textCell);

            PdfPCell qrCell = new PdfPCell();
            qrCell.setBorder(Rectangle.BOX);
            qrCell.setBorderColor(HAIRLINE);
            qrCell.setHorizontalAlignment(Element.ALIGN_CENTER);
            qrCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
            qrCell.setPadding(6f);
            // shortcut: uses OpenPDF built-in 2D PDF417 barcode to avoid adding zxing; swap to ZXing QR if strict NIC QR scan required.
            com.lowagie.text.pdf.BarcodePDF417 barcode = new com.lowagie.text.pdf.BarcodePDF417();
            barcode.setText(qrPayload);
            com.lowagie.text.Image img = barcode.getImage();
            img.scaleToFit(96f, 76f);
            img.setAlignment(Element.ALIGN_CENTER);
            qrCell.addElement(img);
            grid.addCell(qrCell);

            doc.add(grid);
        });
        return this;
    }

    public LinearPdfBuilder table(List<ColumnSpec> columns, Consumer<TableWriter> writerConsumer) {
        sections.add(doc -> {
            PdfPTable table = new PdfPTable(columns.size());
            table.setWidthPercentage(100);
            float[] widths = new float[columns.size()];
            for (int i = 0; i < columns.size(); i++) {
                widths[i] = columns.get(i).widthPercent();
            }
            table.setWidths(widths);
            table.setHeaderRows(1);
            table.setSpacingAfter(16f);

            for (int i = 0; i < columns.size(); i++) {
                ColumnSpec col = columns.get(i);
                PdfPCell th = new PdfPCell(new Phrase(formatHeaderLabel(col.header()), fEyebrow));
                th.setHorizontalAlignment(col.align().pdfAlign);
                th.setVerticalAlignment(Element.ALIGN_MIDDLE);
                th.setBorder(Rectangle.BOTTOM);
                th.setBorderColorBottom(HAIRLINE_STRONG);
                th.setBorderWidthBottom(0.6f);
                th.setPaddingTop(6f);
                th.setPaddingBottom(7.5f);
                th.setPaddingLeft(i == 0 ? 0f : 5f);
                th.setPaddingRight(i == columns.size() - 1 ? 0f : 5f);
                table.addCell(th);
            }

            TableWriter writer = cells -> {
                for (int i = 0; i < columns.size(); i++) {
                    Cell cellModel = i < cells.length ? cells[i] : text("—");
                    Align colAlign = columns.get(i).align();
                    PdfPCell td = renderCell(cellModel, colAlign);
                    if (i == 0) td.setPaddingLeft(0f);
                    if (i == columns.size() - 1) td.setPaddingRight(0f);
                    table.addCell(td);
                }
            };
            writerConsumer.accept(writer);
            doc.add(table);
        });
        return this;
    }

    private PdfPCell renderCell(Cell cellModel, Align defaultAlign) {
        PdfPCell td = new PdfPCell();
        td.setBorder(Rectangle.BOTTOM);
        td.setBorderColor(HAIRLINE);
        td.setBorderWidth(0.5f);
        td.setVerticalAlignment(Element.ALIGN_MIDDLE);
        td.setPaddingTop(8f);
        td.setPaddingBottom(8f);
        td.setPaddingLeft(5f);
        td.setPaddingRight(5f);

        if (cellModel instanceof ItemCell ic) {
            td.setHorizontalAlignment(defaultAlign.pdfAlign);
            Paragraph pName = new Paragraph(ic.name(), fBodyBold);
            pName.setLeading(11f);
            td.addElement(pName);
            if (ic.code() != null && !ic.code().isBlank()) {
                Paragraph pCode = new Paragraph(ic.code(), fMonoSmall);
                pCode.setLeading(10f);
                td.addElement(pCode);
            }
            return td;
        }

        if (cellModel instanceof StatusCell sc) {
            Font pillFont = new Font(fonts().sansBold(), 7f, Font.NORMAL, sc.tone().fg);
            Paragraph p = new Paragraph(sc.label(), pillFont);
            p.setAlignment(defaultAlign.pdfAlign);
            td.setHorizontalAlignment(defaultAlign.pdfAlign);
            td.addElement(p);
            return td;
        }

        TextCell tc = (TextCell) cellModel;
        Align effectiveAlign = tc.alignOverride() != null ? tc.alignOverride() : defaultAlign;
        Font font;
        if (tc.mono()) {
            font = new Font(fonts().monoRegular(), 8.5f, Font.NORMAL, tc.customColor() != null ? tc.customColor() : (tc.bold() ? INK : INK_MUTED));
        } else if (tc.bold()) {
            font = new Font(fonts().sansBold(), 8.5f, Font.NORMAL, tc.customColor() != null ? tc.customColor() : INK);
        } else {
            font = new Font(fonts().sansRegular(), 8.5f, Font.NORMAL, tc.customColor() != null ? tc.customColor() : INK_MUTED);
        }
        td.setHorizontalAlignment(effectiveAlign.pdfAlign);
        Font sansFallback = tc.bold() ? fBodyBold : fBody;
        td.setPhrase(phraseWithFallback(tc.text(), font, sansFallback));
        return td;
    }

    private Phrase phraseWithFallback(String text, Font primary, Font sansFallback) {
        if (text == null || text.isEmpty()) {
            return new Phrase("", primary);
        }
        if (text.indexOf('\u20B9') < 0 || primary.getBaseFont() == null || primary.getBaseFont().charExists('\u20B9')) {
            return new Phrase(text, primary);
        }
        Font symFont = new Font(
                sansFallback.getBaseFont(),
                primary.getSize(),
                primary.getStyle(),
                primary.getColor()
        );
        Phrase phrase = new Phrase();
        int idx = 0;
        for (int i = 0; i < text.length(); i++) {
            if (text.charAt(i) == '\u20B9') {
                if (i > idx) {
                    phrase.add(new com.lowagie.text.Chunk(text.substring(idx, i), primary));
                }
                phrase.add(new com.lowagie.text.Chunk("\u20B9", symFont));
                idx = i + 1;
            }
        }
        if (idx < text.length()) {
            phrase.add(new com.lowagie.text.Chunk(text.substring(idx), primary));
        }
        return phrase;
    }

    public LinearPdfBuilder notesAndTotals(String notesTitle, String notes, TotalLine... totals) {
        sections.add(doc -> {
            PdfPTable row = new PdfPTable(3);
            row.setWidthPercentage(100);
            row.setWidths(new float[]{48f, 6f, 46f});
            row.setSpacingAfter(20f);

            PdfPCell left = new PdfPCell();
            left.setBorder(Rectangle.NO_BORDER);
            left.setPadding(0);
            if (templateConfig.isShowNotes() && notes != null && !notes.isBlank()) {
                Paragraph nt = new Paragraph((notesTitle != null ? notesTitle : "Notes"), fSmall);
                nt.setSpacingAfter(3f);
                left.addElement(nt);
                Paragraph nb = new Paragraph(notes.trim(), fBody);
                nb.setLeading(12.5f);
                left.addElement(nb);
            }
            row.addCell(left);

            PdfPCell gap = new PdfPCell();
            gap.setBorder(Rectangle.NO_BORDER);
            row.addCell(gap);

            PdfPCell right = new PdfPCell();
            right.setBorder(Rectangle.NO_BORDER);
            right.setPadding(0);

            if (totals != null && totals.length > 0) {
                PdfPTable totTable = new PdfPTable(2);
                totTable.setWidthPercentage(100);
                totTable.setWidths(new float[]{48f, 52f});
                for (TotalLine tl : totals) {
                    Font lFont = tl.emphasis() ? fBodyBold : fSmall;
                    Font vFont = tl.dividerAbove() ? fTotal : (tl.emphasis() ? fBodyBold : fMono);

                    PdfPCell lCell = new PdfPCell(new Phrase(tl.label(), lFont));
                    PdfPCell vCell = new PdfPCell(phraseWithFallback(tl.value(), vFont, tl.emphasis() ? fBodyBold : fBody));
                    lCell.setBorder(tl.dividerAbove() ? Rectangle.TOP : Rectangle.NO_BORDER);
                    vCell.setBorder(tl.dividerAbove() ? Rectangle.TOP : Rectangle.NO_BORDER);
                    if (tl.dividerAbove()) {
                        lCell.setBorderColor(HAIRLINE);
                        vCell.setBorderColor(HAIRLINE);
                        lCell.setBorderWidth(0.6f);
                        vCell.setBorderWidth(0.6f);
                        lCell.setPaddingTop(8f);
                        vCell.setPaddingTop(8f);
                    } else {
                        lCell.setPaddingTop(3.5f);
                        vCell.setPaddingTop(3.5f);
                    }
                    lCell.setPaddingLeft(0);
                    vCell.setPaddingRight(0);
                    lCell.setPaddingBottom(3.5f);
                    vCell.setPaddingBottom(3.5f);
                    vCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
                    totTable.addCell(lCell);
                    totTable.addCell(vCell);
                }
                right.addElement(totTable);
            }
            row.addCell(right);
            doc.add(row);
        });
        return this;
    }

    public LinearPdfBuilder notes(String notesTitle, String notes) {
        if (notes == null || notes.isBlank() || !templateConfig.isShowNotes()) {
            return this;
        }
        sections.add(doc -> {
            PdfPTable box = new PdfPTable(1);
            box.setWidthPercentage(100);
            box.setSpacingAfter(14f);
            PdfPCell nc = new PdfPCell();
            nc.setBorder(Rectangle.TOP);
            nc.setBorderColor(HAIRLINE);
            nc.setBorderWidth(0.5f);
            nc.setPaddingTop(8f);
            nc.setPaddingBottom(2f);
            nc.setPaddingLeft(0);
            nc.setPaddingRight(0);
            Paragraph nt = new Paragraph((notesTitle != null ? notesTitle : "Notes"), fSmall);
            nt.setSpacingAfter(3f);
            nc.addElement(nt);
            Paragraph nb = new Paragraph(notes.trim(), fBody);
            nb.setLeading(12f);
            nc.addElement(nb);
            box.addCell(nc);
            doc.add(box);
        });
        return this;
    }

    public LinearPdfBuilder signatures(String... roles) {
        if (roles == null || roles.length == 0 || !templateConfig.isShowSignatures()) {
            return this;
        }
        sections.add(doc -> {
            PdfPTable sig = new PdfPTable(roles.length);
            sig.setWidthPercentage(100);
            sig.setSpacingBefore(10f);
            for (int i = 0; i < roles.length; i++) {
                PdfPCell outer = new PdfPCell();
                outer.setBorder(Rectangle.NO_BORDER);
                outer.setPaddingTop(16f);
                outer.setPaddingBottom(2f);
                outer.setPaddingLeft(i == 0 ? 0f : 12f);
                outer.setPaddingRight(i == roles.length - 1 ? 0f : 12f);

                PdfPTable inner = new PdfPTable(1);
                inner.setWidthPercentage(100);
                PdfPCell line = new PdfPCell(new Phrase(roles[i], fSmall));
                line.setBorder(Rectangle.TOP);
                line.setBorderColor(HAIRLINE);
                line.setBorderWidth(0.5f);
                line.setPaddingTop(5f);
                line.setPaddingLeft(0);
                line.setPaddingRight(0);
                line.setPaddingBottom(0);
                inner.addCell(line);
                outer.addElement(inner);
                sig.addCell(outer);
            }
            doc.add(sig);
        });
        return this;
    }

    public byte[] build() {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            boolean isLetter = "LETTER".equalsIgnoreCase(templateConfig.getPageSize());
            boolean compact = "COMPACT".equalsIgnoreCase(templateConfig.getDensity())
                    || "COMPACT".equalsIgnoreCase(templateConfig.getStylePreset());
            boolean classic = "CLASSIC".equalsIgnoreCase(templateConfig.getStylePreset());
            Color effectiveAccent = parseAccentColor(templateConfig.getAccentColor());

            float marginX = compact ? 34f : 46f;
            float marginTop = compact ? 34f : 44f;
            float marginBottom = compact ? 44f : 52f;
            Document document = new Document(isLetter ? PageSize.LETTER : PageSize.A4, marginX, marginX, marginTop, marginBottom);
            PdfWriter writer = PdfWriter.getInstance(document, out);
            writer.setPageEvent(new LinearChromePageEvent(
                    orgName,
                    docNumber,
                    templateConfig.getFooterNote(),
                    classic ? effectiveAccent : null,
                    fonts().sansRegular()));
            document.open();

            // Mercury Header Block — clean open typography (Classic adds a subtle hairline)
            PdfPTable header = new PdfPTable(2);
            header.setWidthPercentage(100);
            header.setWidths(new float[]{58f, 42f});
            header.setSpacingAfter(compact ? 14f : 20f);

            PdfPCell left = new PdfPCell();
            left.setBorder(classic ? Rectangle.BOTTOM : Rectangle.NO_BORDER);
            if (classic) {
                left.setBorderColor(effectiveAccent);
                left.setBorderWidth(1.2f);
                left.setPaddingBottom(10f);
            } else {
                left.setPadding(0);
            }
            Paragraph dt = new Paragraph(docType, fDocTitle);
            left.addElement(dt);
            Paragraph orgPara = new Paragraph(orgName, fOrg);
            orgPara.setSpacingBefore(3f);
            left.addElement(orgPara);
            if (subtitle != null && !subtitle.isBlank()) {
                Paragraph sub = new Paragraph(subtitle, fSmall);
                sub.setSpacingBefore(1.5f);
                left.addElement(sub);
            }
            if (templateConfig.isShowOrgMeta() && orgMeta != null && !orgMeta.isBlank()) {
                Paragraph om = new Paragraph(orgMeta, fSmall);
                om.setSpacingBefore(1f);
                left.addElement(om);
            }
            header.addCell(left);

            PdfPCell right = new PdfPCell();
            right.setBorder(classic ? Rectangle.BOTTOM : Rectangle.NO_BORDER);
            if (classic) {
                right.setBorderColor(effectiveAccent);
                right.setBorderWidth(1.2f);
                right.setPaddingBottom(10f);
            } else {
                right.setPadding(0);
            }
            right.setHorizontalAlignment(Element.ALIGN_RIGHT);

            if (!docNumber.isBlank()) {
                Paragraph numLbl = new Paragraph("Document number", fSmall);
                numLbl.setAlignment(Element.ALIGN_RIGHT);
                right.addElement(numLbl);
            }

            Paragraph dn = new Paragraph(docNumber, fDocNum);
            dn.setAlignment(Element.ALIGN_RIGHT);
            dn.setSpacingBefore(1.5f);
            right.addElement(dn);

            if (templateConfig.isShowStatus() && rawStatus != null && !rawStatus.isBlank()) {
                StatusTone tone = toneForStatus(rawStatus);
                String statusLabel = humanizeStatus(rawStatus);
                PdfPTable pillWrap = new PdfPTable(1);
                pillWrap.setHorizontalAlignment(Element.ALIGN_RIGHT);
                pillWrap.setSpacingBefore(6f);
                float pillWidth = fonts().sansBold().getWidthPoint(statusLabel, 7.5f) + 18f;
                pillWrap.setTotalWidth(pillWidth);
                pillWrap.setLockedWidth(true);
                Font pillFont = new Font(fonts().sansBold(), 7.5f, Font.NORMAL, tone.fg);
                PdfPCell pc = new PdfPCell(new Phrase(statusLabel, pillFont));
                pc.setBorder(Rectangle.NO_BORDER);
                pc.setHorizontalAlignment(Element.ALIGN_CENTER);
                pc.setVerticalAlignment(Element.ALIGN_MIDDLE);
                pc.setPaddingTop(3f);
                pc.setPaddingBottom(3.5f);
                pc.setPaddingLeft(8f);
                pc.setPaddingRight(8f);
                pc.setCellEvent(new RoundedBadgeEvent(tone.bg, tone.border));
                pillWrap.addCell(pc);
                right.addElement(pillWrap);
            }
            header.addCell(right);
            document.add(header);

            for (Consumer<Document> section : sections) {
                section.accept(document);
            }

            document.close();
            return out.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate PDF for " + docType + " " + docNumber + ": " + e.getMessage(), e);
        }
    }

    public static String formatDate(LocalDate date) {
        return date != null ? date.format(DATE_FMT) : "—";
    }

    public static String formatQty(BigDecimal value) {
        if (value == null) return "0";
        return value.stripTrailingZeros().toPlainString();
    }

    public static String normalizeCurrencyCode(String currencyCode) {
        if (currencyCode == null || currencyCode.isBlank()) {
            return "INR";
        }
        String upper = currencyCode.trim().toUpperCase(Locale.ENGLISH);
        // Strip human suffix like "INR — Indian Rupee" or "USD - US Dollar"
        for (int i = 0; i < upper.length(); i++) {
            char ch = upper.charAt(i);
            if (!Character.isLetter(ch)) {
                String prefix = upper.substring(0, i).trim();
                if (prefix.length() >= 3) {
                    return prefix;
                }
                break;
            }
        }
        return upper.length() >= 3 && upper.chars().allMatch(Character::isLetter) ? upper : "INR";
    }

    public static String formatMoney(BigDecimal value, String currencyCode) {
        BigDecimal safe = value != null ? value : BigDecimal.ZERO;
        String code = normalizeCurrencyCode(currencyCode);
        DecimalFormat df = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(Locale.ENGLISH));
        String formatted = df.format(safe);

        boolean canUseRupee = fonts().supportsRupeeGlyph();
        return switch (code) {
            case "INR" -> canUseRupee ? "\u20B9" + formatted : "INR " + formatted;
            case "USD" -> "$" + formatted;
            case "EUR" -> "\u20AC" + formatted;
            case "GBP" -> "\u00A3" + formatted;
            default -> code + " " + formatted;
        };
    }

    public static String formatHeaderLabel(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String trimmed = raw.trim();
        if (!trimmed.equals(trimmed.toUpperCase(Locale.ENGLISH))) {
            return trimmed;
        }
        String[] words = trimmed.split("\\s+");
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < words.length; i++) {
            String w = words[i];
            if (w.isEmpty()) continue;
            if (out.length() > 0) out.append(' ');
            if (w.equals("#") || w.equals("UOM") || w.equals("PO") || w.equals("GRN")
                    || w.equals("QC") || w.equals("SKU") || w.equals("HSN") || w.equals("GST")
                    || w.equals("PO/GRN")) {
                out.append(w);
            } else if (i == 0) {
                out.append(Character.toUpperCase(w.charAt(0)));
                if (w.length() > 1) out.append(w.substring(1).toLowerCase(Locale.ENGLISH));
            } else {
                out.append(w.toLowerCase(Locale.ENGLISH));
            }
        }
        return out.toString();
    }

    public static String humanizeStatus(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String[] parts = raw.trim().split("_");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            String p = parts[i];
            if (p.isEmpty()) continue;
            if (sb.length() > 0) sb.append(' ');
            sb.append(Character.toUpperCase(p.charAt(0)));
            if (p.length() > 1) {
                sb.append(p.substring(1).toLowerCase(Locale.ENGLISH));
            }
        }
        return sb.toString();
    }

    public static StatusTone toneForStatus(String raw) {
        if (raw == null) return StatusTone.NEUTRAL;
        return switch (raw.toUpperCase(Locale.ENGLISH)) {
            case "COMPLETED", "POSTED", "PAID", "CLOSED", "FULLY_DISPATCHED", "PASSED" -> StatusTone.SUCCESS;
            case "ISSUED", "RELEASED", "CONFIRMED", "IN_PROGRESS", "PARTIALLY_RECEIVED",
                 "PARTIALLY_DISPATCHED", "PARTIALLY_PAID" -> StatusTone.BRAND;
            case "PENDING", "ON_HOLD", "DUE_TODAY" -> StatusTone.WARNING;
            case "CANCELLED", "OVERDUE", "REJECTED", "FAILED" -> StatusTone.DESTRUCTIVE;
            default -> StatusTone.NEUTRAL;
        };
    }

    private record RoundedBadgeEvent(Color bg, Color border) implements PdfPCellEvent {
        @Override
        public void cellLayout(PdfPCell cell, Rectangle pos, PdfContentByte[] canvases) {
            PdfContentByte cb = canvases[PdfPTable.BACKGROUNDCANVAS];
            cb.saveState();
            cb.setColorFill(bg);
            cb.setColorStroke(border);
            cb.setLineWidth(0.5f);
            cb.roundRectangle(pos.getLeft(), pos.getBottom(), pos.getWidth(), pos.getHeight(), 3.5f);
            cb.fillStroke();
            cb.restoreState();
        }
    }

    private static final class LinearChromePageEvent extends PdfPageEventHelper {
        private final String orgName;
        private final String docNumber;
        private final String footerNote;
        private final Color topAccentBar;
        private final BaseFont baseFont;
        private PdfTemplate totalTemplate;

        LinearChromePageEvent(
                String orgName,
                String docNumber,
                String footerNote,
                Color topAccentBar,
                BaseFont baseFont) {
            this.orgName = orgName;
            this.docNumber = docNumber;
            this.footerNote = footerNote;
            this.topAccentBar = topAccentBar;
            this.baseFont = baseFont;
        }

        @Override
        public void onOpenDocument(PdfWriter writer, Document document) {
            totalTemplate = writer.getDirectContent().createTemplate(30, 12);
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            float left = document.left();
            float right = document.right();

            if (topAccentBar != null && writer.getPageNumber() == 1) {
                cb.saveState();
                cb.setColorFill(topAccentBar);
                cb.rectangle(0, document.getPageSize().getHeight() - 4f, document.getPageSize().getWidth(), 4f);
                cb.fill();
                cb.restoreState();
            }

            // Clean Mercury bottom hairline + footer
            cb.saveState();
            float footerRuleY = 36f;
            cb.setColorStroke(HAIRLINE);
            cb.setLineWidth(0.5f);
            cb.moveTo(left, footerRuleY);
            cb.lineTo(right, footerRuleY);
            cb.stroke();
            cb.restoreState();

            Font footerFont = new Font(baseFont, 7.5f, Font.NORMAL, INK_TERTIARY);
            String baseLeft = docNumber.isBlank() ? orgName : orgName + " · " + docNumber;
            String leftText = (footerNote != null && !footerNote.isBlank())
                    ? baseLeft + " — " + footerNote
                    : baseLeft;
            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT, new Phrase(leftText, footerFont), left, 24f, 0);

            String pageText = "Page " + writer.getPageNumber() + " of ";
            float textWidth = baseFont.getWidthPoint(pageText, 7.5f);
            ColumnText.showTextAligned(cb, Element.ALIGN_RIGHT, new Phrase(pageText, footerFont), right - 12f, 24f, 0);
            cb.addTemplate(totalTemplate, right - 12f + 2f, 24f);
            if (textWidth < 0) {
                cb.addTemplate(totalTemplate, right, 24f);
            }
        }

        @Override
        public void onCloseDocument(PdfWriter writer, Document document) {
            totalTemplate.beginText();
            totalTemplate.setFontAndSize(baseFont, 7.5f);
            totalTemplate.setColorFill(INK_TERTIARY);
            totalTemplate.showText(String.valueOf(writer.getPageNumber() - 1));
            totalTemplate.endText();
        }
    }
}
