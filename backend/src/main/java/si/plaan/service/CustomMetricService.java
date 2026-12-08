package si.plaan.service;

import si.plaan.dto.request.SaveCustomMetricRequest;
import si.plaan.dto.response.CustomMetricDefinitionResponse;
import si.plaan.dto.response.CustomMetricValueResponse;

import java.util.List;

public interface CustomMetricService {

    List<CustomMetricDefinitionResponse> getDefinitions(Long orgId);

    CustomMetricDefinitionResponse createDefinition(Long orgId, SaveCustomMetricRequest request, boolean isPlatformAdmin);

    CustomMetricDefinitionResponse updateDefinition(Long orgId, Long id, SaveCustomMetricRequest request, boolean isPlatformAdmin);

    void deleteDefinition(Long orgId, Long id, boolean isPlatformAdmin);

    List<CustomMetricValueResponse> evaluateMetrics(Long orgId);
}
