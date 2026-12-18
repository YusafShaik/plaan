package si.plaan.dto.response;

import si.plaan.entity.RoutingStatus;

import java.time.LocalDateTime;
import java.util.List;

public record RoutingResponse(
    Long id,
    String routingCode,
    Long productId,
    String productCode,
    String productName,
    RoutingStatus status,
    boolean enforceSequence,
    String notes,
    int totalOperations,
    LocalDateTime createdAt,
    LocalDateTime updatedAt,
    List<RoutingOperationResponse> operations
) {}
