package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.CreatePriceListRequest;
import si.plaan.dto.request.UpdatePriceListRequest;
import si.plaan.dto.response.*;

import java.util.List;

public interface PriceListService {

    PageResponse<PriceListResponse> getPriceLists(Long orgId, String search, Boolean active, Pageable pageable);

    PriceListResponse getById(Long orgId, Long id);

    String getNextCode(Long orgId);

    List<PriceListResponse> listActive(Long orgId);

    PriceListResponse create(Long orgId, CreatePriceListRequest request);

    PriceListResponse update(Long orgId, Long id, UpdatePriceListRequest request);

    void delete(Long orgId, Long id);

    ItemPriceLookupResponse lookupPrice(Long orgId, Long customerId, Long itemId);
}
