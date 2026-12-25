package com.mandren.service;

import com.mandren.dto.request.CreateMaterialConsumptionRequest;
import com.mandren.dto.request.UpdateMaterialConsumptionRequest;
import com.mandren.dto.response.MaterialConsumptionResponse;

import java.util.List;

public interface MaterialConsumptionService {

    String getNextConsumptionNumber(Long orgId);

    List<MaterialConsumptionResponse> getMaterialConsumptionsByProductionOrder(Long orgId, Long productionOrderId);

    MaterialConsumptionResponse getMaterialConsumptionById(Long orgId, Long id);

    MaterialConsumptionResponse createMaterialConsumption(Long orgId, CreateMaterialConsumptionRequest request);

    MaterialConsumptionResponse updateMaterialConsumption(Long orgId, Long id, UpdateMaterialConsumptionRequest request);

    MaterialConsumptionResponse postMaterialConsumption(Long orgId, Long id);

    void deleteDraftMaterialConsumption(Long orgId, Long id);
}
