package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.IssueMaintenanceSpareRequest;
import com.mandren.dto.response.MaintenanceWorkOrderSpareResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.support.LotTrackingSupport;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class MaintenanceSpareService {
    private final MaintenanceWorkOrderRepository workOrders;
    private final MaintenanceWorkOrderSpareRepository spares;
    private final ItemRepository items;
    private final WarehouseRepository warehouses;
    private final StockMovementRepository movements;
    private final StockAvailabilityService availability;
    private final StockLockService stockLocks;
    private final WarehouseBinService bins;
    private final InventoryValuationService valuation;
    private final SerialGenealogyService genealogy;
    private final OrganizationConfigService organizationConfig;

    @Transactional(readOnly = true)
    public List<MaintenanceWorkOrderSpareResponse> list(Long orgId, Long orderId) {
        workOrders.findByIdAndOrganizationId(orderId, orgId).orElseThrow(MaintenanceSpareService::missingWorkOrder);
        return spares.findByWorkOrderIdOrderByIdAsc(orderId).stream().map(this::toResponse).toList();
    }

    @Transactional
    public MaintenanceWorkOrderSpareResponse issue(Long orgId, Long orderId, IssueMaintenanceSpareRequest request) {
        if (!organizationConfig.isModuleEnabled(orgId, "INVENTORY")) {
            throw new AccessDeniedException("The inventory module is required to issue spares.");
        }
        MaintenanceWorkOrder order = workOrders.findForUpdate(orderId, orgId)
                .orElseThrow(MaintenanceSpareService::missingWorkOrder);
        String lot = LotTrackingSupport.normalizeLotCode(request.lotCode());
        List<String> requestedSerials = request.serialNumbers() == null ? List.of()
                : request.serialNumbers().stream().map(s -> s.strip().toUpperCase(Locale.ROOT)).sorted().toList();
        var previous = spares.findByWorkOrderIdAndRequestId(orderId, request.requestId());
        if (previous.isPresent()) {
            MaintenanceWorkOrderSpare spare = previous.get();
            WarehouseBin bin = spare.getStockMovement().getBin();
            if (!spare.getItem().getId().equals(request.itemId()) || !spare.getWarehouse().getId().equals(request.warehouseId())
                    || spare.getQuantity().compareTo(request.quantity()) != 0
                    || !Objects.equals(bin == null ? null : bin.getId(), request.binId())
                    || (lot != null && !lot.equals(spare.getStockMovement().getLotCode()))
                    || !spare.getSerialNumbers().equals(requestedSerials)) {
                throw new IllegalStateException("This spare issue request was already used with different quantities or stock.");
            }
            return toResponse(spare);
        }

        if (order.getStatus() != MaintenanceWorkOrderStatus.IN_PROGRESS) {
            throw new IllegalStateException("Start the work order before issuing spare parts.");
        }
        Item item = items.findByIdAndOrganizationId(request.itemId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Spare item not found."));
        Warehouse warehouse = warehouses.findByIdAndOrganizationId(request.warehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Source warehouse not found."));
        if (!item.isActive() || !warehouse.isActive()) {
            throw new IllegalArgumentException("Select an active item and warehouse.");
        }
        WarehouseBin bin = bins.resolveBin(orgId, warehouse.getId(), request.binId());
        stockLocks.lockItemWarehouse(order.getOrganization(), item, warehouse);
        if (availability.getAvailable(orgId, item.getId(), warehouse.getId()).compareTo(request.quantity()) < 0) {
            throw new IllegalArgumentException("Insufficient available stock in the warehouse, after reservations and quality holds.");
        }

        if (item.getTrackingMode() == ItemTrackingMode.SERIAL) {
            String serialLot = genealogy.consumeMaintenanceSerials(item, warehouse, request.quantity(), requestedSerials);
            if (lot != null && !lot.equals(serialLot)) {
                throw new IllegalArgumentException("The selected serial numbers do not belong to this lot.");
            }
            lot = serialLot;
        } else if (!requestedSerials.isEmpty()) {
            throw new IllegalArgumentException("Only serial-tracked items accept serial numbers.");
        }
        if ((item.getTrackingMode() == ItemTrackingMode.LOT
                || item.getTrackingMode() == ItemTrackingMode.LOT_EXPIRY
                || LotTrackingSupport.isRequired(organizationConfig.getFlowPolicies(orgId))) && lot == null) {
            throw new IllegalArgumentException("Select a lot or batch for this spare.");
        }

        var balance = movements.getStockInBinAndLot(orgId, item.getId(), warehouse.getId(), request.binId(), lot);
        if (balance.compareTo(request.quantity()) < 0) {
            throw new IllegalArgumentException("Insufficient stock at the selected bin or lot. Select the bin holding this stock.");
        }
        LocalDate expiry = lot == null ? null : movements
                .findFirstByOrganizationIdAndItemIdAndWarehouseIdAndLotCodeIgnoreCaseAndExpiryDateIsNotNullOrderByIdDesc(
                        orgId, item.getId(), warehouse.getId(), lot)
                .map(StockMovement::getExpiryDate).orElse(null);

        StockMovement movement = valuation.recordOutbound(StockMovement.builder()
                .organization(order.getOrganization()).item(item).warehouse(warehouse).bin(bin)
                .movementType("MAINTENANCE_ISSUE").quantity(request.quantity()).unitOfMeasure(item.getUnitOfMeasure())
                .movementDate(LocalDate.now()).referenceNumber(order.getWorkOrderNumber())
                .lotCode(lot).expiryDate(expiry).build());

        MaintenanceWorkOrderSpare spare = spares.save(MaintenanceWorkOrderSpare.builder()
                .workOrder(order).item(item).warehouse(warehouse).stockMovement(movement).requestId(request.requestId())
                .quantity(request.quantity()).unitCost(movement.getUnitCost()).totalCost(movement.getTotalValue())
                .serialNumbers(requestedSerials).build());
        order.setSparesCost(order.getSparesCost().add(spare.getTotalCost()));
        order.setTotalMaintenanceCost(order.getTotalMaintenanceCost().add(spare.getTotalCost()));
        return toResponse(spare);
    }

    private MaintenanceWorkOrderSpareResponse toResponse(MaintenanceWorkOrderSpare spare) {
        StockMovement movement = spare.getStockMovement();
        return new MaintenanceWorkOrderSpareResponse(spare.getId(), spare.getItem().getId(),
                spare.getItem().getItemCode(), spare.getItem().getName(), spare.getWarehouse().getId(),
                spare.getWarehouse().getName(), movement.getBin() == null ? null : movement.getBin().getBinCode(),
                movement.getLotCode(), spare.getSerialNumbers(), movement.getUnitOfMeasure(),
                spare.getQuantity(), spare.getUnitCost(), spare.getTotalCost(), movement.getId(), spare.getCreatedAt());
    }

    private static ResourceNotFoundException missingWorkOrder() {
        return new ResourceNotFoundException("Maintenance work order not found.");
    }
}
