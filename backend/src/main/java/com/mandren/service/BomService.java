package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CloneBomRevisionRequest;
import com.mandren.dto.request.CreateBomRequest;
import com.mandren.dto.request.UpdateBomRequest;
import com.mandren.dto.response.BomDiffResponse;
import com.mandren.dto.response.BomResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.Bom;
import com.mandren.entity.BomStatus;

import java.time.LocalDate;
import java.util.List;

public interface BomService {

    PageResponse<BomResponse> getBoms(
            Long orgId,
            String search,
            BomStatus status,
            Pageable pageable
    );

    BomResponse getBomById(Long orgId, Long id);

    String getNextBomCode(Long orgId);

    BomResponse createBom(Long orgId, CreateBomRequest request);

    BomResponse updateBom(Long orgId, Long id, UpdateBomRequest request);

    BomResponse activateBom(Long orgId, Long id);

    BomResponse deactivateBom(Long orgId, Long id);

    void deleteDraftBom(Long orgId, Long id);

    BomResponse getActiveBomForProduct(Long orgId, Long productId);

    List<BomResponse> getRevisionsForProduct(Long orgId, Long productId);

    BomResponse cloneRevision(Long orgId, Long sourceBomId, CloneBomRevisionRequest request);

    BomDiffResponse diffBoms(Long orgId, Long fromBomId, Long toBomId);

    Bom resolveEffectiveBomEntity(Long orgId, Long productId, LocalDate asOfDate);

    void validateAcyclicGraphForPromotion(Long orgId, Bom candidateBom);

    boolean datesOverlap(LocalDate fromA, LocalDate toA, LocalDate fromB, LocalDate toB);
}
