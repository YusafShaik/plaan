package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.WarehouseBinRequest;
import com.mandren.dto.response.BinStockBalanceResponse;
import com.mandren.dto.response.WarehouseBinResponse;
import com.mandren.entity.Organization;
import com.mandren.entity.Warehouse;
import com.mandren.entity.WarehouseBin;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.repository.WarehouseBinRepository;
import com.mandren.repository.WarehouseRepository;

import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class WarehouseBinService {

    private final WarehouseBinRepository binRepository;
    private final WarehouseRepository warehouseRepository;
    private final OrganizationRepository organizationRepository;
    private final StockMovementRepository stockMovementRepository;

    @Transactional(readOnly = true)
    public List<WarehouseBinResponse> listBins(Long orgId, Long warehouseId, boolean activeOnly) {
        requireOrg(orgId);
        List<WarehouseBin> rows;
        if (warehouseId == null) {
            rows = binRepository.findByOrganizationIdOrderByWarehouseIdAscZoneAscRackAscBinCodeAsc(orgId);
            if (activeOnly) {
                rows = rows.stream().filter(WarehouseBin::isActive).toList();
            }
        } else if (activeOnly) {
            rows = binRepository.findByOrganizationIdAndWarehouseIdAndActiveTrueOrderByZoneAscRackAscBinCodeAsc(
                    orgId, warehouseId);
        } else {
            rows = binRepository.findByOrganizationIdAndWarehouseIdOrderByZoneAscRackAscBinCodeAsc(
                    orgId, warehouseId);
        }
        return rows.stream().map(this::mapToResponse).toList();
    }

    @Transactional
    public WarehouseBinResponse createBin(Long orgId, WarehouseBinRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        Warehouse warehouse = warehouseRepository.findByIdAndOrganizationId(request.warehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.warehouseId()));

        String binCode = normalizeUpper(request.binCode());
        if (binRepository.existsByWarehouseIdAndBinCodeIgnoreCase(warehouse.getId(), binCode)) {
            throw new IllegalArgumentException(
                    "Bin code '" + binCode + "' already exists in warehouse " + warehouse.getWarehouseCode());
        }

        WarehouseBin bin = WarehouseBin.builder()
                .organization(org)
                .warehouse(warehouse)
                .zone(normalizeUpperNullable(request.zone()))
                .rack(normalizeUpperNullable(request.rack()))
                .binCode(binCode)
                .description(request.description() != null ? request.description().trim() : null)
                .active(request.active() == null || request.active())
                .build();

        return mapToResponse(binRepository.save(bin));
    }

    @Transactional
    public WarehouseBinResponse updateBin(Long orgId, Long id, WarehouseBinRequest request) {
        requireOrg(orgId);
        WarehouseBin bin = binRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse bin not found with id: " + id));
        if (request.warehouseId() != null && !request.warehouseId().equals(bin.getWarehouse().getId())) {
            throw new IllegalArgumentException("Warehouse cannot be changed after bin creation.");
        }

        String binCode = normalizeUpper(request.binCode());
        if (binRepository.existsByWarehouseIdAndBinCodeIgnoreCaseAndIdNot(bin.getWarehouse().getId(), binCode, id)) {
            throw new IllegalArgumentException(
                    "Bin code '" + binCode + "' already exists in warehouse " + bin.getWarehouse().getWarehouseCode());
        }

        bin.setZone(normalizeUpperNullable(request.zone()));
        bin.setRack(normalizeUpperNullable(request.rack()));
        bin.setBinCode(binCode);
        bin.setDescription(request.description() != null ? request.description().trim() : null);
        if (request.active() != null) {
            bin.setActive(request.active());
        }

        return mapToResponse(binRepository.save(bin));
    }

    @Transactional
    public WarehouseBinResponse toggleBinStatus(Long orgId, Long id) {
        requireOrg(orgId);
        WarehouseBin bin = binRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse bin not found with id: " + id));
        bin.setActive(!bin.isActive());
        return mapToResponse(binRepository.save(bin));
    }

    @Transactional(readOnly = true)
    public List<BinStockBalanceResponse> getBinBalances(Long orgId, Long warehouseId, Long binId, String zone) {
        requireOrg(orgId);
        List<BinStockBalanceResponse> rows = stockMovementRepository.aggregateBinStockBalances(orgId, warehouseId, binId);
        if (zone == null || zone.isBlank()) {
            return rows;
        }
        String z = zone.trim();
        return rows.stream().filter(r -> r.zone() != null && r.zone().equalsIgnoreCase(z)).toList();
    }

    /** Shared validator for optional bin references across GRN, MO Issue, Transfer, Adjustment, and Dispatch. */
    @Transactional(readOnly = true)
    public WarehouseBin resolveBin(Long orgId, Long warehouseId, Long binId) {
        if (binId == null) {
            return null;
        }
        requireOrg(orgId);
        WarehouseBin bin = binRepository.findByIdAndOrganizationId(binId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse bin not found with id: " + binId));
        if (warehouseId != null && !bin.getWarehouse().getId().equals(warehouseId)) {
            throw new IllegalArgumentException(
                    "Bin '" + bin.getBinCode() + "' belongs to warehouse " + bin.getWarehouse().getWarehouseCode()
                            + ", not the selected transaction warehouse.");
        }
        if (!bin.isActive()) {
            throw new IllegalArgumentException("Warehouse bin '" + bin.getBinCode() + "' is inactive.");
        }
        return bin;
    }

    private WarehouseBinResponse mapToResponse(WarehouseBin b) {
        StringBuilder full = new StringBuilder();
        if (b.getZone() != null && !b.getZone().isBlank()) full.append(b.getZone()).append(" / ");
        if (b.getRack() != null && !b.getRack().isBlank()) full.append(b.getRack()).append(" / ");
        full.append(b.getBinCode());
        return new WarehouseBinResponse(
                b.getId(),
                b.getWarehouse().getId(),
                b.getWarehouse().getWarehouseCode(),
                b.getWarehouse().getName(),
                b.getZone(),
                b.getRack(),
                b.getBinCode(),
                full.toString(),
                b.getDescription(),
                b.isActive(),
                b.getCreatedAt()
        );
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private static String normalizeUpper(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Bin code is required");
        }
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private static String normalizeUpperNullable(String raw) {
        if (raw == null || raw.isBlank()) return null;
        return raw.trim().toUpperCase(Locale.ROOT);
    }
}
