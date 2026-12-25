package com.mandren.service;

import com.mandren.dto.request.SaveCustomFieldRequest;
import com.mandren.dto.response.CustomFieldDefinitionResponse;

import java.util.List;
import java.util.Map;

public interface CustomFieldService {

    List<CustomFieldDefinitionResponse> getDefinitions(Long orgId, String entityType);

    CustomFieldDefinitionResponse createDefinition(Long orgId, SaveCustomFieldRequest request, boolean isPlatformAdmin);

    CustomFieldDefinitionResponse updateDefinition(Long orgId, Long id, SaveCustomFieldRequest request, boolean isPlatformAdmin);

    void deleteDefinition(Long orgId, Long id, boolean isPlatformAdmin);

    Map<String, Object> validateAndNormalize(Long orgId, String entityType, Map<String, Object> incoming);
}
