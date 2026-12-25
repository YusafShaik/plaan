package com.mandren.service;

import com.mandren.dto.request.SaveCustomMetricRequest;
import com.mandren.dto.response.CustomMetricDefinitionResponse;
import com.mandren.dto.response.CustomMetricValueResponse;

import java.util.List;

public interface CustomMetricService {

    List<CustomMetricDefinitionResponse> getDefinitions(Long orgId);

    CustomMetricDefinitionResponse createDefinition(Long orgId, SaveCustomMetricRequest request, boolean isPlatformAdmin);

    CustomMetricDefinitionResponse updateDefinition(Long orgId, Long id, SaveCustomMetricRequest request, boolean isPlatformAdmin);

    void deleteDefinition(Long orgId, Long id, boolean isPlatformAdmin);

    List<CustomMetricValueResponse> evaluateMetrics(Long orgId);
}
