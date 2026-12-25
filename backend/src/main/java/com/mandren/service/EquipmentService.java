package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateEquipmentRequest;
import com.mandren.dto.request.UpdateEquipmentRequest;
import com.mandren.dto.response.EquipmentResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.EquipmentOperationalStatus;
import com.mandren.entity.EquipmentRecordStatus;

public interface EquipmentService {

    PageResponse<EquipmentResponse> getEquipment(
            Long orgId,
            String search,
            EquipmentOperationalStatus operationalStatus,
            EquipmentRecordStatus recordStatus,
            Pageable pageable
    );

    EquipmentResponse getById(Long orgId, Long id);

    String getNextEquipmentCode(Long orgId);

    EquipmentResponse create(Long orgId, CreateEquipmentRequest request);

    EquipmentResponse update(Long orgId, Long id, UpdateEquipmentRequest request);

    EquipmentResponse activate(Long orgId, Long id);

    EquipmentResponse deactivate(Long orgId, Long id);
}
