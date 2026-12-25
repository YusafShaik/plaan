package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.UpdateIncomingInspectionRequest;
import com.mandren.dto.response.IncomingInspectionResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.GoodsReceipt;
import com.mandren.entity.IncomingInspectionStatus;
import com.mandren.entity.PurchaseOrder;

public interface IncomingInspectionService {

    PageResponse<IncomingInspectionResponse> getInspections(
            Long orgId,
            String search,
            IncomingInspectionStatus status,
            Pageable pageable
    );

    IncomingInspectionResponse getById(Long orgId, Long id);

    IncomingInspectionResponse update(Long orgId, Long id, Long userId, UpdateIncomingInspectionRequest request);

    IncomingInspectionResponse complete(Long orgId, Long id, Long userId, UpdateIncomingInspectionRequest request);

    /** Called atomically from GRN post for lines that require Incoming inspection. */
    void createPendingFromPostedGrn(Long orgId, GoodsReceipt grn, PurchaseOrder po);

    byte[] generateInspectionPdf(Long orgId, Long id);
}
