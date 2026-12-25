package com.mandren.service;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.AuditEventResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.AuditEvent;
import com.mandren.repository.AuditEventRepository;
import com.mandren.security.CustomUserDetails;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final AuditEventRepository auditEventRepository;

    @Transactional
    public void record(
            Long orgId,
            String module,
            String entityType,
            Long entityId,
            String entityCode,
            String action,
            String summary,
            Map<String, Object> before,
            Map<String, Object> after
    ) {
        if (orgId == null) {
            return;
        }
        Long actorId = null;
        String actorEmail = "system";
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated()) {
            if (auth.getPrincipal() instanceof CustomUserDetails details) {
                actorId = details.getId();
                actorEmail = details.getEmail();
            } else if (auth.getName() != null) {
                actorEmail = auth.getName();
            }
        }

        AuditEvent event = AuditEvent.builder()
                .organizationId(orgId)
                .actorUserId(actorId)
                .actorEmail(actorEmail)
                .module(module)
                .entityType(entityType)
                .entityId(entityId)
                .entityCode(entityCode)
                .action(action)
                .summary(summary != null && summary.length() > 500 ? summary.substring(0, 500) : summary)
                .beforeJson(before)
                .afterJson(after)
                .build();
        auditEventRepository.save(event);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditEventResponse> getAuditLogs(
            Long orgId,
            String module,
            String entityType,
            Long actorUserId,
            LocalDate fromDate,
            LocalDate toDate,
            Pageable pageable
    ) {
        Specification<AuditEvent> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organizationId"), orgId));
            if (module != null && !module.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("module")), module.trim().toUpperCase()));
            }
            if (entityType != null && !entityType.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("entityType")), entityType.trim().toUpperCase()));
            }
            if (actorUserId != null) {
                predicates.add(cb.equal(root.get("actorUserId"), actorUserId));
            }
            if (fromDate != null) {
                LocalDateTime start = fromDate.atStartOfDay();
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), start));
            }
            if (toDate != null) {
                LocalDateTime end = toDate.atTime(LocalTime.MAX);
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), end));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<AuditEvent> page = auditEventRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(e -> new AuditEventResponse(
                e.getId(),
                e.getActorUserId(),
                e.getActorEmail(),
                e.getModule(),
                e.getEntityType(),
                e.getEntityId(),
                e.getEntityCode(),
                e.getAction(),
                e.getSummary(),
                e.getBeforeJson(),
                e.getAfterJson(),
                e.getCreatedAt()
        )));
    }
}
