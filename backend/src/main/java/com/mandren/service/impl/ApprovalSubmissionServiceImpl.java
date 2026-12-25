package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.ApprovalRequest;
import com.mandren.entity.ApprovalRequestStatus;
import com.mandren.entity.ApprovalRule;
import com.mandren.entity.ApprovalStep;
import com.mandren.entity.ApprovalStepStatus;
import com.mandren.entity.Organization;
import com.mandren.entity.Role;
import com.mandren.entity.User;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.ApprovalRequestRepository;
import com.mandren.repository.ApprovalRuleRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.UserRepository;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.ApprovalSubmissionService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class ApprovalSubmissionServiceImpl implements ApprovalSubmissionService {

    private final ApprovalRuleRepository ruleRepository;
    private final ApprovalRequestRepository requestRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;

    @Override
    @Transactional(readOnly = true)
    public boolean requiresApproval(
            Long orgId,
            ApprovalEntityType entityType,
            BigDecimal amount,
            Map<String, Object> customFields) {
        return !findMatchingRules(orgId, entityType, amount, customFields).isEmpty();
    }

    @Override
    @Transactional
    public Optional<ApprovalRequest> submitIfRequired(
            Long orgId,
            ApprovalEntityType entityType,
            Long entityId,
            String entityCode,
            String summary,
            BigDecimal amount,
            Map<String, Object> customFields) {
        List<ApprovalRule> matchedRules = findMatchingRules(orgId, entityType, amount, customFields);
        if (matchedRules.isEmpty()) {
            return Optional.empty();
        }

        List<ApprovalRule.StepDefinition> combinedSteps = new java.util.ArrayList<>();
        int stageOffset = 0;
        for (ApprovalRule rule : matchedRules) {
            if (rule.getSteps() == null || rule.getSteps().isEmpty()) {
                continue;
            }
            List<ApprovalRule.StepDefinition> ordered = rule.getSteps().stream()
                    .sorted(Comparator.comparingInt(ApprovalRule.StepDefinition::getStepOrder))
                    .toList();
            int maxOrderInRule = 0;
            for (ApprovalRule.StepDefinition def : ordered) {
                int effectiveOrder = stageOffset + def.getStepOrder();
                maxOrderInRule = Math.max(maxOrderInRule, def.getStepOrder());
                combinedSteps.add(ApprovalRule.StepDefinition.builder()
                        .stepOrder(effectiveOrder)
                        .stepName(def.getStepName())
                        .approverType(def.getApproverType())
                        .approverRole(def.getApproverRole())
                        .approverUserId(def.getApproverUserId())
                        .approverOrgRoleId(def.getApproverOrgRoleId())
                        .approverOrgRoleName(def.getApproverOrgRoleName())
                        .build());
            }
            stageOffset += Math.max(maxOrderInRule, 1);
        }

        if (combinedSteps.isEmpty()) {
            return Optional.empty();
        }

        ApprovalRule primaryRule = matchedRules.get(0);

        // Cancel any stale pending request for the same entity before opening a fresh one
        List<ApprovalRequest> existingPending = requestRepository
                .findByOrganizationIdAndEntityTypeAndEntityIdAndStatus(
                        orgId, entityType, entityId, ApprovalRequestStatus.PENDING);
        for (ApprovalRequest old : existingPending) {
            old.setStatus(ApprovalRequestStatus.CANCELLED);
            old.setResolvedAt(LocalDateTime.now());
            requestRepository.save(old);
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        User requester = resolveCurrentUser(orgId);

        int firstStageOrder = combinedSteps.get(0).getStepOrder();

        ApprovalRequest req = ApprovalRequest.builder()
                .organization(org)
                .rule(primaryRule)
                .entityType(entityType)
                .entityId(entityId)
                .entityCode(entityCode)
                .summary(summary)
                .amount(amount)
                .status(ApprovalRequestStatus.PENDING)
                .currentStepOrder(firstStageOrder)
                .requestedBy(requester)
                .build();

        for (ApprovalRule.StepDefinition def : combinedSteps) {
            String type = def.getApproverType() != null ? def.getApproverType() : "ROLE";
            req.addStep(ApprovalStep.builder()
                    .stepOrder(def.getStepOrder())
                    .stepName(def.getStepName())
                    .approverType(type)
                    .approverRole("ROLE".equals(type)
                            ? (def.getApproverRole() != null ? def.getApproverRole() : Role.ROLE_ORG_ADMIN)
                            : null)
                    .approverUserId("USER".equals(type) ? def.getApproverUserId() : null)
                    .approverOrgRoleId("ORG_ROLE".equals(type) ? def.getApproverOrgRoleId() : null)
                    .approverOrgRoleName("ORG_ROLE".equals(type) ? def.getApproverOrgRoleName() : null)
                    .status(def.getStepOrder() == firstStageOrder ? ApprovalStepStatus.PENDING : ApprovalStepStatus.WAITING)
                    .build());
        }

        return Optional.of(requestRepository.save(req));
    }

    private List<ApprovalRule> findMatchingRules(
            Long orgId,
            ApprovalEntityType entityType,
            BigDecimal amount,
            Map<String, Object> customFields) {
        List<ApprovalRule> rules = ruleRepository
                .findByOrganizationIdAndEntityTypeAndActiveTrueOrderByPriorityAscIdAsc(orgId, entityType);
        return rules.stream()
                .filter(rule -> matches(rule, amount, customFields))
                .toList();
    }

    private boolean matches(ApprovalRule rule, BigDecimal amount, Map<String, Object> customFields) {
        String op = rule.getConditionOperator() != null ? rule.getConditionOperator().trim().toUpperCase() : "ALWAYS";
        if ("ALWAYS".equals(op)) {
            return true;
        }
        Object actual = null;
        String field = rule.getConditionField();
        if (field != null && field.startsWith("custom_fields.") && customFields != null) {
            actual = customFields.get(field.substring("custom_fields.".length()));
        } else {
            actual = amount != null ? amount : BigDecimal.ZERO;
        }
        String expected = rule.getConditionValue();
        if (actual == null || expected == null) {
            return false;
        }
        try {
            BigDecimal actualNum = new BigDecimal(String.valueOf(actual));
            BigDecimal expectedNum = new BigDecimal(expected.trim());
            int cmp = actualNum.compareTo(expectedNum);
            return switch (op) {
                case "GT" -> cmp > 0;
                case "GTE" -> cmp >= 0;
                case "LT" -> cmp < 0;
                case "LTE" -> cmp <= 0;
                case "EQ" -> cmp == 0;
                default -> false;
            };
        } catch (NumberFormatException ex) {
            return "EQ".equals(op) && String.valueOf(actual).trim().equalsIgnoreCase(expected.trim());
        }
    }

    private User resolveCurrentUser(Long orgId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof CustomUserDetails details) {
            return userRepository.findById(details.getId())
                    .filter(u -> u.getOrganization().getId().equals(orgId))
                    .orElse(null);
        }
        return null;
    }
}
