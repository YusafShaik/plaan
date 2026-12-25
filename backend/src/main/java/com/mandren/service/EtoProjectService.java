package com.mandren.service;

import com.mandren.dto.request.*;
import com.mandren.dto.response.EngineeringProjectResponse;
import com.mandren.dto.response.SalesInvoiceResponse;
import com.mandren.entity.EngineeringProjectStatus;
import com.mandren.entity.WbsTaskStatus;

import java.util.List;

public interface EtoProjectService {
    List<EngineeringProjectResponse> listProjects(Long orgId, EngineeringProjectStatus status);
    EngineeringProjectResponse getProject(Long orgId, Long id);
    EngineeringProjectResponse createProject(Long orgId, CreateEngineeringProjectRequest request);
    EngineeringProjectResponse updateProjectStatus(Long orgId, Long id, EngineeringProjectStatus status);
    EngineeringProjectResponse addWbsTask(Long orgId, Long id, WbsTaskRequest request);
    EngineeringProjectResponse updateWbsTaskStatus(Long orgId, Long id, Long taskId, WbsTaskStatus status);
    EngineeringProjectResponse addMilestone(Long orgId, Long id, BillingMilestoneRequest request);
    SalesInvoiceResponse completeAndBillMilestone(Long orgId, Long id, Long milestoneId, boolean postImmediately);
    EngineeringProjectResponse linkOrderToProject(Long orgId, Long id, LinkOrderToProjectRequest request);
}
