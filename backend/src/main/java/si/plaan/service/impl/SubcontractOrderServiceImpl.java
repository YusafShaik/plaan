package si.plaan.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import si.plaan.dto.request.CreateSubcontractOrderRequest;
import si.plaan.dto.request.ReceiveSubcontractOrderRequest;
import si.plaan.dto.request.SubcontractLineRequest;
import si.plaan.dto.request.UpdateSubcontractOrderRequest;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.SubcontractOrderResponse;
import si.plaan.entity.Item;
import si.plaan.entity.Organization;
import si.plaan.entity.StockMovement;
import si.plaan.entity.SubcontractOrder;
import si.plaan.entity.SubcontractOrderMaterial;
import si.plaan.entity.SubcontractOrderOutput;
import si.plaan.entity.SubcontractOrderStatus;
import si.plaan.entity.Supplier;
import si.plaan.entity.Warehouse;
import si.plaan.exception.ResourceNotFoundException;
import si.plaan.repository.ItemRepository;
import si.plaan.repository.OrganizationRepository;
import si.plaan.repository.StockMovementRepository;
import si.plaan.repository.SubcontractOrderRepository;
import si.plaan.repository.SupplierRepository;
import si.plaan.repository.WarehouseRepository;
import si.plaan.service.SubcontractOrderService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubcontractOrderServiceImpl implements SubcontractOrderService {

    private static final String PREFIX = "SC-";

    private final SubcontractOrderRepository subcontractOrderRepository;
    private final OrganizationRepository organizationRepository;
    private final SupplierRepository supplierRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final StockMovementRepository stockMovementRepository;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<SubcontractOrderResponse> list(Long orgId, String search, SubcontractOrderStatus status, Pageable pageable) {
        requireOrg(orgId);
        Page<SubcontractOrderResponse> page = subcontractOrderRepository
                .search(orgId, blankToNull(search), status, pageable)
                .map(this::mapToResponse);
        return PageResponse.from(page);
    }

    @Override
    @Transactional(readOnly = true)
    public SubcontractOrderResponse get(Long orgId, Long id) {
        return mapToResponse(load(orgId, id));
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextJobNumber(Long orgId) {
        requireOrg(orgId);
        return String.format("%s%03d", PREFIX, subcontractOrderRepository.findMaxJobNumber(orgId, PREFIX) + 1);
    }

    @Override
    @Transactional
    public SubcontractOrderResponse create(Long orgId, CreateSubcontractOrderRequest request) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

        String jobNumber = request.jobNumber() == null || request.jobNumber().isBlank()
                ? getNextJobNumber(orgId)
                : request.jobNumber().trim().toUpperCase();
        if (subcontractOrderRepository.existsByOrganizationIdAndJobNumber(orgId, jobNumber)) {
            throw new IllegalArgumentException("Job number already exists: " + jobNumber);
        }

        SubcontractOrder order = SubcontractOrder.builder()
                .organization(org)
                .jobNumber(jobNumber)
                .supplier(loadSupplier(orgId, request.supplierId()))
                .issueWarehouse(loadWarehouse(orgId, request.issueWarehouseId()))
                .receiveWarehouse(loadWarehouse(orgId, request.receiveWarehouseId()))
                .jobDate(request.jobDate())
                .expectedReturnDate(request.expectedReturnDate())
                .notes(clean(request.notes()))
                .status(SubcontractOrderStatus.DRAFT)
                .build();

        attachLines(orgId, order, request.materials(), request.outputs());
        SubcontractOrder saved = subcontractOrderRepository.save(order);
        log.info("Subcontract job created: id={}, number={}, orgId={}", saved.getId(), saved.getJobNumber(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SubcontractOrderResponse update(Long orgId, Long id, UpdateSubcontractOrderRequest request) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft subcontract jobs can be edited");
        }
        order.setSupplier(loadSupplier(orgId, request.supplierId()));
        order.setIssueWarehouse(loadWarehouse(orgId, request.issueWarehouseId()));
        order.setReceiveWarehouse(loadWarehouse(orgId, request.receiveWarehouseId()));
        order.setJobDate(request.jobDate());
        order.setExpectedReturnDate(request.expectedReturnDate());
        order.setNotes(clean(request.notes()));
        order.clearLines();
        attachLines(orgId, order, request.materials(), request.outputs());
        return mapToResponse(subcontractOrderRepository.save(order));
    }

    @Override
    @Transactional
    public SubcontractOrderResponse issue(Long orgId, Long id) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft jobs can be issued. Current: " + order.getStatus());
        }
        if (order.getMaterials().isEmpty()) {
            throw new IllegalArgumentException("At least one material line is required to issue");
        }

        Warehouse warehouse = order.getIssueWarehouse();
        for (SubcontractOrderMaterial line : order.getMaterials()) {
            BigDecimal onHand = stockMovementRepository.getCurrentStockForItemAndWarehouse(
                    orgId, line.getItem().getId(), warehouse.getId());
            if (onHand == null) onHand = BigDecimal.ZERO;
            if (onHand.compareTo(line.getQuantity()) < 0) {
                throw new IllegalArgumentException(
                        "Insufficient stock for " + line.getItem().getItemCode()
                                + " (need " + line.getQuantity() + ", have " + onHand + ")");
            }
        }

        for (SubcontractOrderMaterial line : order.getMaterials()) {
            stockMovementRepository.save(StockMovement.builder()
                    .organization(order.getOrganization())
                    .item(line.getItem())
                    .warehouse(warehouse)
                    .movementType("SUBCONTRACT_ISSUE")
                    .quantity(line.getQuantity())
                    .unitOfMeasure(line.getUnitOfMeasure())
                    .movementDate(order.getJobDate())
                    .referenceNumber(order.getJobNumber())
                    .build());
        }

        order.setStatus(SubcontractOrderStatus.ISSUED);
        order.setIssuedAt(LocalDateTime.now());
        SubcontractOrder saved = subcontractOrderRepository.save(order);
        log.info("Subcontract job issued: id={}, number={}", saved.getId(), saved.getJobNumber());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SubcontractOrderResponse receive(Long orgId, Long id, ReceiveSubcontractOrderRequest request) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.ISSUED) {
            throw new IllegalStateException("Only issued jobs can be received. Current: " + order.getStatus());
        }

        Map<Long, BigDecimal> qtyByLine = new HashMap<>();
        for (ReceiveSubcontractOrderRequest.ReceiveLine rl : request.outputs()) {
            if (rl.receivedQuantity().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Received quantity cannot be negative");
            }
            qtyByLine.put(rl.outputLineId(), rl.receivedQuantity());
        }

        Warehouse warehouse = order.getReceiveWarehouse();
        for (SubcontractOrderOutput line : order.getOutputs()) {
            BigDecimal qty = qtyByLine.getOrDefault(line.getId(), line.getExpectedQuantity());
            if (qty.compareTo(BigDecimal.ZERO) <= 0) {
                line.setReceivedQuantity(BigDecimal.ZERO);
                continue;
            }
            line.setReceivedQuantity(qty);
            stockMovementRepository.save(StockMovement.builder()
                    .organization(order.getOrganization())
                    .item(line.getItem())
                    .warehouse(warehouse)
                    .movementType("SUBCONTRACT_RECEIPT")
                    .quantity(qty)
                    .unitOfMeasure(line.getUnitOfMeasure())
                    .movementDate(java.time.LocalDate.now())
                    .referenceNumber(order.getJobNumber())
                    .build());
        }

        order.setStatus(SubcontractOrderStatus.RECEIVED);
        order.setReceivedAt(LocalDateTime.now());
        SubcontractOrder saved = subcontractOrderRepository.save(order);
        log.info("Subcontract job received: id={}, number={}", saved.getId(), saved.getJobNumber());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void cancel(Long orgId, Long id) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft jobs can be cancelled");
        }
        order.setStatus(SubcontractOrderStatus.CANCELLED);
        subcontractOrderRepository.save(order);
    }

    private void attachLines(
            Long orgId,
            SubcontractOrder order,
            List<SubcontractLineRequest> materials,
            List<SubcontractLineRequest> outputs) {
        for (SubcontractLineRequest req : materials) {
            if (req.quantity() == null || req.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Material quantity must be positive");
            }
            Item item = loadItem(orgId, req.itemId());
            order.addMaterial(SubcontractOrderMaterial.builder()
                    .item(item)
                    .quantity(req.quantity())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .build());
        }
        for (SubcontractLineRequest req : outputs) {
            if (req.quantity() == null || req.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Output quantity must be positive");
            }
            Item item = loadItem(orgId, req.itemId());
            order.addOutput(SubcontractOrderOutput.builder()
                    .item(item)
                    .expectedQuantity(req.quantity())
                    .receivedQuantity(null)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .build());
        }
    }

    private SubcontractOrder load(Long orgId, Long id) {
        requireOrg(orgId);
        return subcontractOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Subcontract job not found with id: " + id));
    }

    private Supplier loadSupplier(Long orgId, Long id) {
        return supplierRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + id));
    }

    private Warehouse loadWarehouse(Long orgId, Long id) {
        return warehouseRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + id));
    }

    private Item loadItem(Long orgId, Long id) {
        return itemRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + id));
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
    }

    private String clean(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private SubcontractOrderResponse mapToResponse(SubcontractOrder o) {
        return new SubcontractOrderResponse(
                o.getId(),
                o.getJobNumber(),
                o.getSupplier().getId(),
                o.getSupplier().getSupplierCode(),
                o.getSupplier().getName(),
                o.getIssueWarehouse().getId(),
                o.getIssueWarehouse().getWarehouseCode(),
                o.getIssueWarehouse().getName(),
                o.getReceiveWarehouse().getId(),
                o.getReceiveWarehouse().getWarehouseCode(),
                o.getReceiveWarehouse().getName(),
                o.getJobDate(),
                o.getExpectedReturnDate(),
                o.getNotes(),
                o.getStatus(),
                o.getIssuedAt(),
                o.getReceivedAt(),
                o.getMaterials().stream().map(m -> new SubcontractOrderResponse.MaterialLine(
                        m.getId(),
                        m.getItem().getId(),
                        m.getItem().getItemCode(),
                        m.getItem().getName(),
                        m.getQuantity(),
                        m.getUnitOfMeasure()
                )).toList(),
                o.getOutputs().stream().map(out -> new SubcontractOrderResponse.OutputLine(
                        out.getId(),
                        out.getItem().getId(),
                        out.getItem().getItemCode(),
                        out.getItem().getName(),
                        out.getExpectedQuantity(),
                        out.getReceivedQuantity(),
                        out.getUnitOfMeasure()
                )).toList(),
                o.getCreatedAt(),
                o.getUpdatedAt()
        );
    }
}
