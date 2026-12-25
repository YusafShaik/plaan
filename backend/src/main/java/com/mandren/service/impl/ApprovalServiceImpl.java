package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.SaveApprovalRuleRequest;
import com.mandren.dto.response.ApprovalRequestResponse;
import com.mandren.dto.response.ApprovalRuleResponse;
import com.mandren.dto.response.ApprovalStepResponse;
import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.ApprovalRequest;
import com.mandren.entity.ApprovalRequestStatus;
import com.mandren.entity.ApprovalRule;
import com.mandren.entity.ApprovalState;
import com.mandren.entity.ApprovalStep;
import com.mandren.entity.ApprovalStepStatus;
import com.mandren.entity.Expense;
import com.mandren.entity.GoodsReceipt;
import com.mandren.entity.Item;
import com.mandren.entity.Lead;
import com.mandren.entity.OrgRole;
import com.mandren.entity.Organization;
import com.mandren.entity.PurchaseOrder;
import com.mandren.entity.PurchaseOrderStatus;
import com.mandren.entity.PurchaseRequisition;
import com.mandren.entity.PurchaseRequisitionStatus;
import com.mandren.entity.Role;
import com.mandren.entity.SalesOrder;
import com.mandren.entity.User;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.ApprovalRequestRepository;
import com.mandren.repository.ApprovalRuleRepository;
import com.mandren.repository.ExpenseRepository;
import com.mandren.repository.GoodsReceiptRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.LeadRepository;
import com.mandren.repository.OrgRoleRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.PurchaseOrderRepository;
import com.mandren.repository.PurchaseRequisitionRepository;
import com.mandren.repository.SalesOrderRepository;
import com.mandren.repository.UserRepository;
import com.mandren.service.ApprovalService;
import com.mandren.service.ExpenseService;
import com.mandren.service.GoodsReceiptService;
import com.mandren.service.OrganizationConfigService;
import com.mandren.service.PurchaseOrderService;
import com.mandren.service.SalesOrderService;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ApprovalServiceImpl implements ApprovalService {

    private static final Set<String> ALLOWED_OPERATORS = Set.of("ALWAYS", "GT", "GTE", "LT", "LTE", "EQ");

    private final ApprovalRuleRepository ruleRepository;
    private final ApprovalRequestRepository requestRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationConfigService organizationConfigService;
    private final UserRepository userRepository;
    private final OrgRoleRepository orgRoleRepository;

    private final PurchaseOrderRepository purchaseOrderRepository;
    private final PurchaseRequisitionRepository purchaseRequisitionRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final ItemRepository itemRepository;
    private final ExpenseRepository expenseRepository;
    private final GoodsReceiptRepository goodsReceiptRepository;
    private final LeadRepository leadRepository;

    private final PurchaseOrderService purchaseOrderService;
    private final SalesOrderService salesOrderService;
    private final ExpenseService expenseService;
    private final GoodsReceiptService goodsReceiptService;

    @Override
    @Transactional(readOnly = true)
    public List<ApprovalRuleResponse> getRules(Long orgId) {
        return ruleRepository.findByOrganizationIdOrderByEntityTypeAscPriorityAscIdAsc(orgId).stream()
                .map(this::mapRule)
                .toList();
    }

    @Override
    @Transactional
    public ApprovalRuleResponse createRule(Long orgId, SaveApprovalRuleRequest request, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        ApprovalRule rule = ApprovalRule.builder().organization(org).build();
        applyRuleFields(orgId, rule, request);
        return mapRule(ruleRepository.save(rule));
    }

    @Override
    @Transactional
    public ApprovalRuleResponse updateRule(Long orgId, Long ruleId, SaveApprovalRuleRequest request, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        ApprovalRule rule = ruleRepository.findByIdAndOrganizationId(ruleId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval rule not found with id: " + ruleId));
        applyRuleFields(orgId, rule, request);
        return mapRule(ruleRepository.save(rule));
    }

    @Override
    @Transactional
    public void deleteRule(Long orgId, Long ruleId, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        ApprovalRule rule = ruleRepository.findByIdAndOrganizationId(ruleId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval rule not found with id: " + ruleId));
        requestRepository.clearRuleReference(rule.getId());
        ruleRepository.delete(rule);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ApprovalRequestResponse> getInbox(Long orgId, Long userId, Role role, Long orgRoleId) {
        return requestRepository.findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(
                        orgId, ApprovalRequestStatus.PENDING).stream()
                .filter(req -> isStepActionableBy(req, userId, role, orgRoleId))
                .map(this::mapRequest)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ApprovalRequestResponse> getRequests(
            Long orgId,
            ApprovalRequestStatus status,
            ApprovalEntityType entityType) {
        List<ApprovalRequest> list = status != null
                ? requestRepository.findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(orgId, status)
                : requestRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId);
        return list.stream()
                .filter(req -> entityType == null || req.getEntityType() == entityType)
                .map(this::mapRequest)
                .toList();
    }

    @Override
    @Transactional
    public ApprovalRequestResponse approveStep(
            Long orgId, Long userId, Role role, Long orgRoleId, Long requestId, Long stepId, String comments) {
        ApprovalRequest req = loadPendingRequest(orgId, requestId);
        ApprovalStep currentStep = resolveTargetStep(req, userId, role, orgRoleId, stepId);

        User actor = userId != null ? userRepository.findById(userId).orElse(null) : null;
        currentStep.setStatus(ApprovalStepStatus.APPROVED);
        currentStep.setActedBy(actor);
        currentStep.setActedAt(LocalDateTime.now());
        currentStep.setComments(comments != null && !comments.isBlank() ? comments.trim() : null);

        // Any one approver in the current step satisfies the step (OR within a step).
        // Sibling PENDING entries in the same step_order are marked SKIPPED, then we
        // advance to the next mandatory vertical step.
        for (ApprovalStep s : req.getSteps()) {
            if (s.getStepOrder() == currentStep.getStepOrder()
                    && s.getStatus() == ApprovalStepStatus.PENDING) {
                s.setStatus(ApprovalStepStatus.SKIPPED);
            }
        }

        int nextStageOrder = req.getSteps().stream()
                .filter(s -> s.getStepOrder() > currentStep.getStepOrder()
                        && s.getStatus() == ApprovalStepStatus.WAITING)
                .mapToInt(ApprovalStep::getStepOrder)
                .min()
                .orElse(-1);

        if (nextStageOrder != -1) {
            for (ApprovalStep s : req.getSteps()) {
                if (s.getStepOrder() == nextStageOrder && s.getStatus() == ApprovalStepStatus.WAITING) {
                    s.setStatus(ApprovalStepStatus.PENDING);
                }
            }
            req.setCurrentStepOrder(nextStageOrder);
            return mapRequest(requestRepository.save(req));
        }

        req.setStatus(ApprovalRequestStatus.APPROVED);
        req.setResolvedAt(LocalDateTime.now());
        ApprovalRequest saved = requestRepository.save(req);
        finalizeApprovedEntity(orgId, saved);
        return mapRequest(saved);
    }

    @Override
    @Transactional
    public ApprovalRequestResponse rejectStep(
            Long orgId, Long userId, Role role, Long orgRoleId, Long requestId, Long stepId, String comments) {
        ApprovalRequest req = loadPendingRequest(orgId, requestId);
        ApprovalStep currentStep = resolveTargetStep(req, userId, role, orgRoleId, stepId);

        User actor = userId != null ? userRepository.findById(userId).orElse(null) : null;
        currentStep.setStatus(ApprovalStepStatus.REJECTED);
        currentStep.setActedBy(actor);
        currentStep.setActedAt(LocalDateTime.now());
        currentStep.setComments(comments != null && !comments.isBlank() ? comments.trim() : null);

        req.setStatus(ApprovalRequestStatus.REJECTED);
        req.setResolvedAt(LocalDateTime.now());
        ApprovalRequest saved = requestRepository.save(req);
        markEntityRejected(orgId, saved);
        return mapRequest(saved);
    }

    private ApprovalRequest loadPendingRequest(Long orgId, Long requestId) {
        ApprovalRequest req = requestRepository.findByIdAndOrganizationId(requestId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval request not found with id: " + requestId));
        if (req.getStatus() != ApprovalRequestStatus.PENDING) {
            throw new IllegalStateException("Approval request is already " + req.getStatus());
        }
        return req;
    }

    private ApprovalStep resolveTargetStep(
            ApprovalRequest req, Long userId, Role role, Long orgRoleId, Long stepId) {
        List<ApprovalStep> pendingInStage = req.getSteps().stream()
                .filter(s -> s.getStepOrder() == req.getCurrentStepOrder()
                        && s.getStatus() == ApprovalStepStatus.PENDING)
                .toList();
        if (pendingInStage.isEmpty()) {
            throw new IllegalStateException("No active pending approval step found");
        }
        ApprovalStep target = stepId != null
                ? pendingInStage.stream()
                        .filter(s -> stepId.equals(s.getId()))
                        .findFirst()
                        .orElseThrow(() -> new IllegalStateException("Requested approval step is not currently pending"))
                : pendingInStage.stream()
                        .filter(s -> canActOnStep(s, userId, role, orgRoleId))
                        .findFirst()
                        .orElse(pendingInStage.get(0));

        if (!canActOnStep(target, userId, role, orgRoleId)) {
            throw new AccessDeniedException("You are not authorized to act on step: " + target.getStepName());
        }
        return target;
    }

    private void finalizeApprovedEntity(Long orgId, ApprovalRequest req) {
        switch (req.getEntityType()) {
            case PURCHASE_ORDER -> {
                PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found"));
                po.setApprovalState(ApprovalState.APPROVED);
                purchaseOrderRepository.save(po);
                purchaseOrderService.updateStatus(orgId, po.getId(), PurchaseOrderStatus.ISSUED);
            }
            case SALES_ORDER -> {
                SalesOrder so = salesOrderRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Sales order not found"));
                so.setApprovalState(ApprovalState.APPROVED);
                salesOrderRepository.save(so);
                salesOrderService.confirmSalesOrder(orgId, so.getId());
            }
            case ITEM -> {
                Item item = itemRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Item not found"));
                item.setApprovalState(ApprovalState.APPROVED);
                item.setActive(true);
                itemRepository.save(item);
            }
            case EXPENSE -> {
                Expense expense = expenseRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
                expense.setApprovalState(ApprovalState.APPROVED);
                expenseRepository.save(expense);
                expenseService.postExpense(orgId, expense.getId());
            }
            case GOODS_RECEIPT -> {
                GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found"));
                grn.setApprovalState(ApprovalState.APPROVED);
                goodsReceiptRepository.save(grn);
                goodsReceiptService.postGoodsReceipt(orgId, grn.getId());
            }
            case LEAD -> {
                Lead lead = leadRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
                lead.setApprovalState(ApprovalState.APPROVED);
                leadRepository.save(lead);
            }
            case PURCHASE_REQUISITION -> {
                PurchaseRequisition pr = purchaseRequisitionRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Purchase requisition not found"));
                pr.setApprovalState(ApprovalState.APPROVED);
                pr.setStatus(PurchaseRequisitionStatus.APPROVED);
                purchaseRequisitionRepository.save(pr);
            }
        }
    }

    private void markEntityRejected(Long orgId, ApprovalRequest req) {
        switch (req.getEntityType()) {
            case PURCHASE_ORDER -> purchaseOrderRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                    .ifPresent(po -> { po.setApprovalState(ApprovalState.REJECTED); purchaseOrderRepository.save(po); });
            case SALES_ORDER -> salesOrderRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                    .ifPresent(so -> { so.setApprovalState(ApprovalState.REJECTED); salesOrderRepository.save(so); });
            case ITEM -> itemRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                    .ifPresent(it -> { it.setApprovalState(ApprovalState.REJECTED); itemRepository.save(it); });
            case EXPENSE -> expenseRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                    .ifPresent(ex -> { ex.setApprovalState(ApprovalState.REJECTED); expenseRepository.save(ex); });
            case GOODS_RECEIPT -> goodsReceiptRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                    .ifPresent(grn -> { grn.setApprovalState(ApprovalState.REJECTED); goodsReceiptRepository.save(grn); });
            case LEAD -> leadRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                    .ifPresent(l -> { l.setApprovalState(ApprovalState.REJECTED); leadRepository.save(l); });
            case PURCHASE_REQUISITION -> purchaseRequisitionRepository.findByIdAndOrganizationId(req.getEntityId(), orgId)
                    .ifPresent(pr -> {
                        pr.setApprovalState(ApprovalState.REJECTED);
                        pr.setStatus(PurchaseRequisitionStatus.REJECTED);
                        purchaseRequisitionRepository.save(pr);
                    });
        }
    }

    private void applyRuleFields(Long orgId, ApprovalRule rule, SaveApprovalRuleRequest request) {
        String op = request.conditionOperator() != null && !request.conditionOperator().isBlank()
                ? request.conditionOperator().trim().toUpperCase()
                : "ALWAYS";
        if (!ALLOWED_OPERATORS.contains(op)) {
            throw new IllegalArgumentException("Unsupported condition operator: " + op);
        }
        rule.setEntityType(request.entityType());
        rule.setName(request.name().trim());
        rule.setConditionField(request.conditionField() != null && !request.conditionField().isBlank()
                ? request.conditionField().trim() : null);
        rule.setConditionOperator(op);
        rule.setConditionValue(request.conditionValue() != null && !request.conditionValue().isBlank()
                ? request.conditionValue().trim() : null);
        rule.setActive(request.active() == null || request.active());
        rule.setPriority(request.priority() != null ? request.priority() : 10);

        List<ApprovalRule.StepDefinition> steps = new ArrayList<>();
        for (int i = 0; i < request.steps().size(); i++) {
            SaveApprovalRuleRequest.StepRequest s = request.steps().get(i);
            String approverType = normalizeApproverType(s.approverType());
            int order = s.stepOrder() != null && s.stepOrder() > 0 ? s.stepOrder() : (i + 1);

            Long orgRoleId = null;
            String orgRoleName = null;
            if ("ORG_ROLE".equals(approverType)) {
                if (s.approverOrgRoleId() == null) {
                    throw new IllegalArgumentException("Company role is required for step: " + s.stepName());
                }
                OrgRole customRole = orgRoleRepository.findByIdAndOrganizationId(s.approverOrgRoleId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Role not found with id: " + s.approverOrgRoleId()));
                orgRoleId = customRole.getId();
                orgRoleName = customRole.getName();
            } else if ("USER".equals(approverType) && s.approverUserId() == null) {
                throw new IllegalArgumentException("Approver user is required for USER step: " + s.stepName());
            }

            steps.add(ApprovalRule.StepDefinition.builder()
                    .stepOrder(order)
                    .stepName(s.stepName().trim())
                    .approverType(approverType)
                    .approverRole("ROLE".equals(approverType)
                            ? (s.approverRole() != null ? s.approverRole() : Role.ROLE_ORG_ADMIN)
                            : null)
                    .approverUserId("USER".equals(approverType) ? s.approverUserId() : null)
                    .approverOrgRoleId(orgRoleId)
                    .approverOrgRoleName(orgRoleName)
                    .build());
        }
        rule.setSteps(steps);
    }

    private String normalizeApproverType(String raw) {
        if ("ORG_ROLE".equalsIgnoreCase(raw)) return "ORG_ROLE";
        if ("USER".equalsIgnoreCase(raw)) return "USER";
        return "ROLE";
    }

    private void ensureCanConfigure(Long orgId, boolean isPlatformAdmin) {
        if (isPlatformAdmin) return;
        if (!organizationConfigService.getConfig(orgId).allowOrgAdminCustomization()) {
            throw new AccessDeniedException("Approval rule customization is managed by the Platform Administrator.");
        }
    }

    private boolean isStepActionableBy(ApprovalRequest req, Long userId, Role role, Long orgRoleId) {
        return req.getSteps().stream()
                .filter(s -> s.getStepOrder() == req.getCurrentStepOrder() && s.getStatus() == ApprovalStepStatus.PENDING)
                .anyMatch(s -> canActOnStep(s, userId, role, orgRoleId));
    }

    private boolean canActOnStep(ApprovalStep step, Long userId, Role role, Long orgRoleId) {
        if (role == Role.ROLE_ORG_ADMIN || role == Role.ROLE_ADMIN) {
            return true;
        }
        if ("ORG_ROLE".equals(step.getApproverType())) {
            return orgRoleId != null && orgRoleId.equals(step.getApproverOrgRoleId());
        }
        if ("USER".equals(step.getApproverType())) {
            return userId != null && userId.equals(step.getApproverUserId());
        }
        return role != null && role == step.getApproverRole();
    }

    private ApprovalRuleResponse mapRule(ApprovalRule r) {
        return new ApprovalRuleResponse(
                r.getId(),
                r.getEntityType(),
                r.getName(),
                r.getConditionField(),
                r.getConditionOperator(),
                r.getConditionValue(),
                r.isActive(),
                r.getPriority(),
                r.getSteps()
        );
    }

    private ApprovalRequestResponse mapRequest(ApprovalRequest req) {
        Long orgId = req.getOrganization() != null ? req.getOrganization().getId() : null;
        List<User> activeUsers = orgId != null
                ? userRepository.findByOrganizationIdAndActiveTrueOrderByFullNameAsc(orgId)
                : List.of();

        List<ApprovalStepResponse> stepResponses = req.getSteps().stream()
                .map(s -> new ApprovalStepResponse(
                        s.getId(),
                        s.getStepOrder(),
                        s.getStepName(),
                        s.getApproverType(),
                        s.getApproverRole(),
                        s.getApproverUserId(),
                        s.getApproverOrgRoleId(),
                        s.getApproverOrgRoleName(),
                        s.getStatus(),
                        s.getActedBy() != null ? s.getActedBy().getId() : null,
                        s.getActedBy() != null ? s.getActedBy().getFullName() : null,
                        s.getActedAt(),
                        s.getComments(),
                        resolveStepApprovers(s, activeUsers)
                ))
                .toList();

        return new ApprovalRequestResponse(
                req.getId(),
                req.getEntityType(),
                req.getEntityId(),
                req.getEntityCode(),
                req.getSummary(),
                req.getAmount(),
                req.getStatus(),
                req.getCurrentStepOrder(),
                req.getRequestedBy() != null ? req.getRequestedBy().getId() : null,
                req.getRequestedBy() != null ? req.getRequestedBy().getFullName() : null,
                req.getResolvedAt(),
                req.getCreatedAt(),
                stepResponses
        );
    }

    private List<ApprovalStepResponse.ApproverPerson> resolveStepApprovers(
            ApprovalStep step, List<User> activeUsers) {
        if (activeUsers == null || activeUsers.isEmpty()) {
            return List.of();
        }
        return activeUsers.stream()
                .filter(u -> matchesApproverTarget(step, u))
                .map(u -> new ApprovalStepResponse.ApproverPerson(
                        u.getId(),
                        u.getFullName(),
                        u.getEmail()))
                .toList();
    }

    private boolean matchesApproverTarget(ApprovalStep step, User u) {
        String type = step.getApproverType();
        if ("USER".equals(type)) {
            return step.getApproverUserId() != null && step.getApproverUserId().equals(u.getId());
        }
        if ("ORG_ROLE".equals(type)) {
            return step.getApproverOrgRoleId() != null
                    && u.getOrgRole() != null
                    && step.getApproverOrgRoleId().equals(u.getOrgRole().getId());
        }
        Role targetRole = step.getApproverRole();
        if (targetRole == null) {
            return false;
        }
        if (targetRole == Role.ROLE_ADMIN) {
            return u.getRole() == Role.ROLE_ADMIN || u.getRole() == Role.ROLE_ORG_ADMIN;
        }
        return u.getRole() == targetRole;
    }
}
