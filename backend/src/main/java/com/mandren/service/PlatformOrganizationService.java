package com.mandren.service;

import com.mandren.dto.request.CreateOrganizationRequest;
import com.mandren.dto.request.UpdateOrganizationStatusRequest;
import com.mandren.dto.response.OrganizationResponse;

import java.util.List;

public interface PlatformOrganizationService {
    List<OrganizationResponse> getAllOrganizations();
    OrganizationResponse createOrganization(CreateOrganizationRequest request);
    OrganizationResponse updateOrganizationStatus(Long id, UpdateOrganizationStatusRequest request);
}
