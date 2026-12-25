package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.SalesCreditNoteItem;

import java.math.BigDecimal;

public interface SalesCreditNoteItemRepository extends JpaRepository<SalesCreditNoteItem, Long> {

    @Query("""
            SELECT COALESCE(SUM(i.quantity), 0)
            FROM SalesCreditNoteItem i
            WHERE i.salesInvoiceItem.id = :invoiceItemId
              AND i.salesCreditNote.status = com.mandren.entity.SalesCreditNoteStatus.POSTED
              AND (:excludeCreditNoteId IS NULL OR i.salesCreditNote.id <> :excludeCreditNoteId)
            """)
    BigDecimal sumPostedReturnedQuantity(
            @Param("invoiceItemId") Long invoiceItemId,
            @Param("excludeCreditNoteId") Long excludeCreditNoteId);
}
