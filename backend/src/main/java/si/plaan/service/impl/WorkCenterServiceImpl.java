package si.plaan.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import si.plaan.dto.request.CreateWorkCenterRequest;
import si.plaan.dto.request.UpdateWorkCenterRequest;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.WorkCenterResponse;
import si.plaan.entity.Organization;
import si.plaan.entity.WorkCenter;
import si.plaan.exception.ResourceNotFoundException;
import si.plaan.repository.OrganizationRepository;
import si.plaan.repository.WorkCenterRepository;
import si.plaan.service.WorkCenterService;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkCenterServiceImpl implements WorkCenterService {

    private static final String CODE_PREFIX = "WC-";

    private final WorkCenterRepository workCenterRepository;
    private final OrganizationRepository organizationRepository;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<WorkCenterResponse> getWorkCenters(
            Long orgId, String search, Boolean active, Pageable pageable) {
        requireOrg(orgId);
        Specification<WorkCenter> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("code")), pattern),
                        cb.like(cb.lower(root.get("name")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<WorkCenter> page = workCenterRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::map));
    }

    @Override
    @Transactional(readOnly = true)
    public List<WorkCenterResponse> listActive(Long orgId) {
        requireOrg(orgId);
        return workCenterRepository.findByOrganizationIdAndActiveTrueOrderByCodeAsc(orgId).stream()
                .map(this::map)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public WorkCenterResponse getById(Long orgId, Long id) {
        requireOrg(orgId);
        return map(find(orgId, id));
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextCode(Long orgId) {
        requireOrg(orgId);
        int max = workCenterRepository.findMaxWorkCenterNumberByOrganizationId(orgId);
        return String.format("%s%03d", CODE_PREFIX, max + 1);
    }

    @Override
    @Transactional
    public WorkCenterResponse create(Long orgId, CreateWorkCenterRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
        String name = request.name().trim();
        if (name.isEmpty()) {
            throw new IllegalArgumentException("Name is required");
        }
        String code = request.code() != null && !request.code().isBlank()
                ? request.code().trim().toUpperCase(Locale.ROOT)
                : getNextCode(orgId);
        if (workCenterRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, code)) {
            throw new IllegalArgumentException("Work center code already exists: " + code);
        }
        WorkCenter saved = workCenterRepository.save(WorkCenter.builder()
                .organization(org)
                .code(code)
                .name(name)
                .description(blankToNull(request.description()))
                .active(true)
                .build());
        log.info("Created work center {} for org {}", saved.getCode(), orgId);
        return map(saved);
    }

    @Override
    @Transactional
    public WorkCenterResponse update(Long orgId, Long id, UpdateWorkCenterRequest request) {
        requireOrg(orgId);
        WorkCenter wc = find(orgId, id);
        wc.setName(request.name().trim());
        wc.setDescription(blankToNull(request.description()));
        return map(workCenterRepository.save(wc));
    }

    @Override
    @Transactional
    public WorkCenterResponse toggleStatus(Long orgId, Long id) {
        requireOrg(orgId);
        WorkCenter wc = find(orgId, id);
        wc.setActive(!wc.isActive());
        return map(workCenterRepository.save(wc));
    }

    private WorkCenter find(Long orgId, Long id) {
        return workCenterRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Work center not found with id: " + id));
    }

    private WorkCenterResponse map(WorkCenter wc) {
        return new WorkCenterResponse(
                wc.getId(),
                wc.getCode(),
                wc.getName(),
                wc.getDescription(),
                wc.isActive(),
                wc.getCreatedAt()
        );
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private static String blankToNull(String s) {
        if (s == null || s.isBlank()) return null;
        return s.trim();
    }
}
