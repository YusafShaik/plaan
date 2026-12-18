package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.CloneBomRevisionRequest;
import si.plaan.dto.request.CreateBomRequest;
import si.plaan.dto.request.UpdateBomRequest;
import si.plaan.dto.response.BomDiffResponse;
import si.plaan.dto.response.BomResponse;
import si.plaan.dto.response.PageResponse;
import si.plaan.entity.Bom;
import si.plaan.entity.BomStatus;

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
