package com.mandren.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.ConvertLeadRequest;
import com.mandren.dto.request.CreateCustomerRequest;
import com.mandren.dto.request.CreateLeadActivityRequest;
import com.mandren.dto.request.CreateSalesOrderRequest;
import com.mandren.dto.request.LeadItemRequest;
import com.mandren.dto.request.SaveLeadRequest;
import com.mandren.dto.request.UpdateLeadStageRequest;
import com.mandren.dto.response.CustomerResponse;
import com.mandren.dto.response.LeadActivityResponse;
import com.mandren.dto.response.LeadItemResponse;
import com.mandren.dto.response.LeadResponse;
import com.mandren.dto.response.LeadSummaryResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.SalesOrderResponse;
import com.mandren.dto.response.UserSummaryResponse;
import com.mandren.entity.Customer;
import com.mandren.entity.Item;
import com.mandren.entity.Lead;
import com.mandren.entity.LeadActivity;
import com.mandren.entity.LeadActivityType;
import com.mandren.entity.LeadItem;
import com.mandren.entity.LeadStage;
import com.mandren.entity.Organization;
import com.mandren.entity.SalesOrder;
import com.mandren.entity.SalesOrderStatus;
import com.mandren.entity.User;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.CustomerRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.LeadActivityRepository;
import com.mandren.repository.LeadRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.SalesOrderRepository;
import com.mandren.repository.UserRepository;
import com.mandren.service.CustomerService;
import com.mandren.service.LeadService;
import com.mandren.service.SalesOrderService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class LeadServiceImpl implements LeadService {

    private static final String LEAD_PREFIX = "LD-";
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final Set<LeadStage> CLOSED_STAGES = EnumSet.of(LeadStage.WON, LeadStage.LOST);

    private final LeadRepository leadRepository;
    private final LeadActivityRepository leadActivityRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final ItemRepository itemRepository;
    private final CustomerRepository customerRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final CustomerService customerService;
    private final SalesOrderService salesOrderService;
    private final com.mandren.service.CustomFieldService customFieldService;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<LeadResponse> getLeads(
            Long orgId,
            String search,
            LeadStage stage,
            Long ownerId,
            String followUpScope,
            Pageable pageable) {
        requireOrg(orgId);
        LocalDate today = LocalDate.now();

        Specification<Lead> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (stage != null) {
                predicates.add(cb.equal(root.get("stage"), stage));
            }
            if (ownerId != null) {
                predicates.add(cb.equal(root.get("owner").get("id"), ownerId));
            }
            if (followUpScope != null && !followUpScope.isBlank() && !"ALL".equalsIgnoreCase(followUpScope)) {
                String scope = followUpScope.trim().toUpperCase();
                if ("OPEN".equals(scope)) {
                    predicates.add(cb.not(root.get("stage").in(CLOSED_STAGES)));
                } else if ("DUE_TODAY".equals(scope)) {
                    predicates.add(cb.not(root.get("stage").in(CLOSED_STAGES)));
                    predicates.add(cb.equal(root.get("nextFollowUpDate"), today));
                } else if ("OVERDUE".equals(scope)) {
                    predicates.add(cb.not(root.get("stage").in(CLOSED_STAGES)));
                    predicates.add(cb.lessThan(root.get("nextFollowUpDate"), today));
                } else if ("DUE_OR_OVERDUE".equals(scope)) {
                    predicates.add(cb.not(root.get("stage").in(CLOSED_STAGES)));
                    predicates.add(cb.lessThanOrEqualTo(root.get("nextFollowUpDate"), today));
                }
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("leadCode")), pattern),
                        cb.like(cb.lower(root.get("companyName")), pattern),
                        cb.like(cb.lower(root.get("contactPerson")), pattern),
                        cb.like(cb.lower(root.get("phone")), pattern),
                        cb.like(cb.lower(root.get("email")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Lead> page = leadRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(lead -> mapToResponse(lead, false)));
    }

    @Override
    @Transactional(readOnly = true)
    public LeadResponse getLeadById(Long orgId, Long id) {
        requireOrg(orgId);
        return mapToResponse(findLead(orgId, id), true);
    }

    @Override
    @Transactional(readOnly = true)
    public LeadSummaryResponse getSummary(Long orgId, Long ownerId) {
        requireOrg(orgId);
        LocalDate today = LocalDate.now();
        if (ownerId != null) {
            return new LeadSummaryResponse(
                    leadRepository.countByOrganizationIdAndOwnerIdAndStageNotIn(orgId, ownerId, CLOSED_STAGES),
                    leadRepository.countByOrganizationIdAndOwnerIdAndStageNotInAndNextFollowUpDateLessThanEqual(
                            orgId, ownerId, CLOSED_STAGES, today),
                    leadRepository.countByOrganizationIdAndOwnerIdAndStageNotInAndNextFollowUpDateBefore(
                            orgId, ownerId, CLOSED_STAGES, today),
                    leadRepository.sumEstimatedValueByOrganizationIdAndOwnerIdAndStageNotIn(orgId, ownerId, CLOSED_STAGES)
            );
        }
        return new LeadSummaryResponse(
                leadRepository.countByOrganizationIdAndStageNotIn(orgId, CLOSED_STAGES),
                leadRepository.countByOrganizationIdAndStageNotInAndNextFollowUpDateLessThanEqual(
                        orgId, CLOSED_STAGES, today),
                leadRepository.countByOrganizationIdAndStageNotInAndNextFollowUpDateBefore(
                        orgId, CLOSED_STAGES, today),
                leadRepository.sumEstimatedValueByOrganizationIdAndStageNotIn(orgId, CLOSED_STAGES)
        );
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextLeadCode(Long orgId) {
        requireOrg(orgId);
        return String.format("%s%03d", LEAD_PREFIX, leadRepository.findMaxLeadNumberByOrganizationId(orgId) + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserSummaryResponse> getOwners(Long orgId) {
        requireOrg(orgId);
        return userRepository.findByOrganizationIdAndActiveTrueOrderByFullNameAsc(orgId).stream()
                .map(u -> new UserSummaryResponse(
                        u.getId(),
                        u.getEmail(),
                        u.getFullName(),
                        u.getRole(),
                        orgId
                ))
                .toList();
    }

    @Override
    @Transactional
    public LeadResponse createLead(Long orgId, Long userId, SaveLeadRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        String code = cleanString(request.leadCode()) != null
                ? request.leadCode().trim().toUpperCase()
                : getNextLeadCode(orgId);
        if (leadRepository.existsByOrganizationIdAndLeadCodeIgnoreCase(orgId, code)) {
            throw new IllegalArgumentException("Lead code '" + code + "' already exists in this organization");
        }

        User owner = resolveOwner(orgId, request.ownerId() != null ? request.ownerId() : userId);
        Lead lead = Lead.builder()
                .organization(org)
                .leadCode(code)
                .stage(LeadStage.NEW)
                .currency(org.getBaseCurrency() != null && !org.getBaseCurrency().isBlank() ? org.getBaseCurrency() : "INR")
                .build();

        applySaveFields(lead, request, owner, orgId);
        Lead saved = leadRepository.save(lead);

        User actor = userId != null ? userRepository.findById(userId).orElse(owner) : owner;
        recordActivity(org, saved, LeadActivityType.STAGE_CHANGE, "Lead created at stage NEW", saved.getNextFollowUpDate(), actor);

        log.info("Lead created: id={}, code={}, orgId={}", saved.getId(), saved.getLeadCode(), orgId);
        return mapToResponse(saved, true);
    }

    @Override
    @Transactional
    public LeadResponse updateLead(Long orgId, Long id, SaveLeadRequest request) {
        requireOrg(orgId);
        Lead lead = findLead(orgId, id);
        checkVersion(lead, request.version());
        if (lead.getStage() == LeadStage.WON) {
            throw new IllegalStateException("Converted leads cannot be edited");
        }

        User owner = request.ownerId() != null ? resolveOwner(orgId, request.ownerId()) : lead.getOwner();
        applySaveFields(lead, request, owner, orgId);
        Lead saved = leadRepository.saveAndFlush(lead);
        return mapToResponse(saved, true);
    }

    @Override
    @Transactional
    public LeadResponse updateStage(Long orgId, Long userId, Long id, UpdateLeadStageRequest request) {
        requireOrg(orgId);
        Lead lead = findLead(orgId, id);
        checkVersion(lead, request.version());

        LeadStage current = lead.getStage();
        LeadStage target = request.stage();
        if (current == LeadStage.WON) {
            throw new IllegalStateException("Converted leads are terminal and cannot change stage");
        }
        if (target == LeadStage.WON) {
            throw new IllegalStateException("Use lead conversion to mark a lead as WON");
        }
        if (current == LeadStage.LOST && target != LeadStage.QUALIFIED) {
            throw new IllegalStateException("Lost leads can only be reopened to QUALIFIED");
        }
        if (current == target) {
            return mapToResponse(lead, true);
        }

        User actor = resolveActor(orgId, userId, lead.getOwner());
        if (target == LeadStage.LOST) {
            String reason = cleanString(request.lostReason());
            if (reason == null) {
                throw new IllegalArgumentException("Lost reason is required when marking a lead as LOST");
            }
            lead.setLostReason(reason);
            lead.setLostNotes(cleanString(request.lostNotes()));
            lead.setNextFollowUpDate(null);
            lead.setStage(LeadStage.LOST);
            Lead saved = leadRepository.saveAndFlush(lead);
            recordActivity(lead.getOrganization(), saved, LeadActivityType.STAGE_CHANGE,
                    "Stage changed from " + current + " to LOST (" + reason + ")", null, actor);
            return mapToResponse(saved, true);
        }

        if (current == LeadStage.LOST) {
            lead.setLostReason(null);
            lead.setLostNotes(null);
        }
        lead.setStage(target);
        Lead saved = leadRepository.saveAndFlush(lead);
        recordActivity(lead.getOrganization(), saved, LeadActivityType.STAGE_CHANGE,
                "Stage changed from " + current + " to " + target, saved.getNextFollowUpDate(), actor);
        return mapToResponse(saved, true);
    }

    @Override
    @Transactional
    public LeadResponse reopenLead(Long orgId, Long userId, Long id) {
        requireOrg(orgId);
        Lead lead = findLead(orgId, id);
        if (lead.getStage() != LeadStage.LOST) {
            throw new IllegalStateException("Only LOST leads can be reopened");
        }
        return updateStage(orgId, userId, id, new UpdateLeadStageRequest(LeadStage.QUALIFIED, null, null, lead.getVersion()));
    }

    @Override
    @Transactional
    public LeadResponse addActivity(Long orgId, Long userId, Long id, CreateLeadActivityRequest request) {
        requireOrg(orgId);
        Lead lead = findLead(orgId, id);
        User actor = resolveActor(orgId, userId, lead.getOwner());

        String summary = cleanString(request.summary());
        if (summary == null) {
            throw new IllegalArgumentException("Activity summary is required");
        }
        if (request.nextFollowUpDate() != null) {
            lead.setNextFollowUpDate(request.nextFollowUpDate());
        }
        String actionNote = cleanString(request.nextActionNote());
        if (actionNote != null) {
            lead.setNextActionNote(actionNote);
        }
        lead = leadRepository.saveAndFlush(lead);

        recordActivity(lead.getOrganization(), lead, request.type(), summary, request.nextFollowUpDate(), actor);
        return mapToResponse(lead, true);
    }

    @Override
    @Transactional
    public LeadResponse convertLead(Long orgId, Long userId, Long id, ConvertLeadRequest request) {
        requireOrg(orgId);
        Lead lead = findLead(orgId, id);
        checkVersion(lead, request.version());

        if (lead.getStage() == LeadStage.WON || lead.getConvertedCustomer() != null) {
            throw new IllegalStateException("Lead is already converted");
        }
        if (lead.getStage() == LeadStage.LOST) {
            throw new IllegalStateException("Reopen lost lead before converting");
        }

        Customer customer;
        if (request.mode() == ConvertLeadRequest.ConversionMode.LINK_EXISTING) {
            if (request.existingCustomerId() == null) {
                throw new IllegalArgumentException("Existing customer is required when linking");
            }
            customer = customerRepository.findByIdAndOrganizationId(request.existingCustomerId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + request.existingCustomerId()));
            if (!customer.isActive()) {
                throw new IllegalArgumentException("Cannot link lead to inactive customer: " + customer.getName());
            }
        } else {
            String name = coalesce(cleanString(request.customerName()), lead.getCompanyName());
            CreateCustomerRequest customerReq = new CreateCustomerRequest(
                    null,
                    name,
                    coalesce(cleanString(request.contactPerson()), lead.getContactPerson()),
                    coalesce(cleanString(request.phone()), lead.getPhone()),
                    coalesce(cleanString(request.email()), lead.getEmail()),
                    coalesce(cleanString(request.billingAddress()), lead.getBillingAddress()),
                    coalesce(cleanString(request.shippingAddress()), lead.getShippingAddress()),
                    coalesce(cleanString(request.taxId()), lead.getTaxId()),
                    true
            );
            CustomerResponse created = customerService.createCustomer(orgId, customerReq);
            customer = customerRepository.findByIdAndOrganizationId(created.id(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found after creation"));
        }

        SalesOrder salesOrder = null;
        if (request.createSalesOrder()) {
            if (request.dispatchWarehouseId() == null) {
                throw new IllegalArgumentException("Dispatch warehouse is required when creating a sales order");
            }
            if (request.salesOrderItems() == null || request.salesOrderItems().isEmpty()) {
                throw new IllegalArgumentException("At least one item is required when creating a sales order");
            }
            LocalDate orderDate = request.orderDate() != null ? request.orderDate() : LocalDate.now();
            String soNotes = coalesce(cleanString(request.salesOrderNotes()), lead.getNotes());
            CreateSalesOrderRequest soReq = new CreateSalesOrderRequest(
                    null,
                    customer.getId(),
                    request.dispatchWarehouseId(),
                    orderDate,
                    request.expectedDeliveryDate(),
                    null,
                    customer.getBillingAddress(),
                    customer.getShippingAddress(),
                    soNotes,
                    SalesOrderStatus.DRAFT,
                    request.salesOrderItems()
            );
            SalesOrderResponse createdSo = salesOrderService.createSalesOrder(orgId, soReq);
            salesOrder = salesOrderRepository.findByIdAndOrganizationId(createdSo.id(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Sales order not found after creation"));
        }

        lead.setStage(LeadStage.WON);
        lead.setConvertedCustomer(customer);
        lead.setConvertedSalesOrder(salesOrder);
        lead.setConvertedAt(LocalDateTime.now());
        lead.setNextFollowUpDate(null);
        Lead saved = leadRepository.saveAndFlush(lead);

        User actor = resolveActor(orgId, userId, lead.getOwner());
        String msg = "Converted to customer " + customer.getCustomerCode()
                + (salesOrder != null ? " and draft sales order " + salesOrder.getOrderNumber() : "");
        recordActivity(lead.getOrganization(), saved, LeadActivityType.STAGE_CHANGE, msg, null, actor);

        log.info("Lead converted: id={}, code={}, customer={}, salesOrder={}, orgId={}",
                saved.getId(), saved.getLeadCode(), customer.getCustomerCode(),
                salesOrder != null ? salesOrder.getOrderNumber() : "none", orgId);
        return mapToResponse(saved, true);
    }

    private void applySaveFields(Lead lead, SaveLeadRequest request, User owner, Long orgId) {
        String companyName = cleanString(request.companyName());
        if (companyName == null) {
            throw new IllegalArgumentException("Company name is required");
        }
        String phone = cleanString(request.phone());
        String email = cleanString(request.email());
        if (phone == null && email == null) {
            throw new IllegalArgumentException("Phone or email is required");
        }
        validateEmail(email);

        lead.setCompanyName(companyName);
        lead.setContactPerson(cleanString(request.contactPerson()));
        lead.setPhone(phone);
        lead.setEmail(email);
        String taxId = cleanString(request.taxId());
        lead.setTaxId(taxId != null ? taxId.toUpperCase() : null);
        lead.setBillingAddress(cleanString(request.billingAddress()));
        lead.setShippingAddress(cleanString(request.shippingAddress()));
        lead.setSource(request.source());
        lead.setOwner(owner);
        lead.setEstimatedValue(request.estimatedValue());
        lead.setExpectedCloseDate(request.expectedCloseDate());
        lead.setNextFollowUpDate(request.nextFollowUpDate());
        lead.setNextActionNote(cleanString(request.nextActionNote()));
        lead.setNotes(cleanString(request.notes()));
        lead.setCustomFields(customFieldService.validateAndNormalize(orgId, "LEAD", request.customFields()));

        if (request.items() != null) {
            lead.clearItems();
            for (LeadItemRequest itemReq : request.items()) {
                Item item = null;
                if (itemReq.itemId() != null) {
                    item = itemRepository.findByIdAndOrganizationId(itemReq.itemId(), orgId)
                            .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + itemReq.itemId()));
                }
                String desc = cleanString(itemReq.itemDescription());
                if (desc == null && item != null) {
                    desc = item.getName();
                }
                if (desc == null) {
                    throw new IllegalArgumentException("Item description or catalog item is required");
                }
                lead.addItem(LeadItem.builder()
                        .item(item)
                        .itemDescription(desc)
                        .estimatedQuantity(itemReq.estimatedQuantity())
                        .targetUnitPrice(itemReq.targetUnitPrice() != null ? itemReq.targetUnitPrice() : BigDecimal.ZERO)
                        .build());
            }
        }
    }

    private void recordActivity(
            Organization org,
            Lead lead,
            LeadActivityType type,
            String summary,
            LocalDate nextFollowUpDate,
            User createdBy) {
        leadActivityRepository.save(LeadActivity.builder()
                .organization(org)
                .lead(lead)
                .type(type)
                .summary(summary)
                .nextFollowUpDate(nextFollowUpDate)
                .createdBy(createdBy)
                .build());
    }

    private Lead findLead(Long orgId, Long id) {
        return leadRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found with id: " + id));
    }

    private User resolveOwner(Long orgId, Long ownerId) {
        if (ownerId == null) {
            throw new IllegalArgumentException("Lead owner is required");
        }
        User user = userRepository.findById(ownerId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + ownerId));
        if (!user.getOrganization().getId().equals(orgId) || !user.isActive()) {
            throw new IllegalArgumentException("Selected owner must be an active user in this organization");
        }
        return user;
    }

    private User resolveActor(Long orgId, Long userId, User fallback) {
        if (userId == null) return fallback;
        return userRepository.findById(userId)
                .filter(u -> u.getOrganization().getId().equals(orgId))
                .orElse(fallback);
    }

    private void checkVersion(Lead lead, Long requestedVersion) {
        if (requestedVersion != null && lead.getVersion() != null && !requestedVersion.equals(lead.getVersion())) {
            throw new ObjectOptimisticLockingFailureException(Lead.class, lead.getId());
        }
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private void validateEmail(String email) {
        if (email != null && !EMAIL_PATTERN.matcher(email).matches()) {
            throw new IllegalArgumentException("Invalid email format: '" + email + "'");
        }
    }

    private String cleanString(String value) {
        if (value == null || value.trim().isBlank()) return null;
        return value.trim();
    }

    private String coalesce(String preferred, String fallback) {
        return preferred != null ? preferred : fallback;
    }

    private LeadResponse mapToResponse(Lead lead, boolean includeDetails) {
        List<LeadItemResponse> items = includeDetails
                ? lead.getItems().stream()
                    .map(li -> new LeadItemResponse(
                            li.getId(),
                            li.getItem() != null ? li.getItem().getId() : null,
                            li.getItem() != null ? li.getItem().getItemCode() : null,
                            li.getItem() != null ? li.getItem().getName() : null,
                            li.getItem() != null ? li.getItem().getUnitOfMeasure() : null,
                            li.getItemDescription(),
                            li.getEstimatedQuantity(),
                            li.getTargetUnitPrice()
                    ))
                    .toList()
                : List.of();

        List<LeadActivityResponse> activities = includeDetails
                ? leadActivityRepository.findByLeadIdAndOrganizationIdOrderByCreatedAtDescIdDesc(
                        lead.getId(), lead.getOrganization().getId()).stream()
                    .map(act -> new LeadActivityResponse(
                            act.getId(),
                            act.getType(),
                            act.getSummary(),
                            act.getNextFollowUpDate(),
                            act.getCreatedBy() != null ? act.getCreatedBy().getId() : null,
                            act.getCreatedBy() != null ? act.getCreatedBy().getFullName() : null,
                            act.getCreatedAt()
                    ))
                    .toList()
                : List.of();

        Customer cust = lead.getConvertedCustomer();
        SalesOrder so = lead.getConvertedSalesOrder();
        return new LeadResponse(
                lead.getId(),
                lead.getLeadCode(),
                lead.getCompanyName(),
                lead.getContactPerson(),
                lead.getPhone(),
                lead.getEmail(),
                lead.getTaxId(),
                lead.getBillingAddress(),
                lead.getShippingAddress(),
                lead.getStage(),
                lead.getSource(),
                lead.getOwner().getId(),
                lead.getOwner().getFullName(),
                lead.getEstimatedValue(),
                lead.getCurrency(),
                lead.getExpectedCloseDate(),
                lead.getNextFollowUpDate(),
                lead.getNextActionNote(),
                lead.getNotes(),
                lead.getLostReason(),
                lead.getLostNotes(),
                cust != null ? cust.getId() : null,
                cust != null ? cust.getCustomerCode() : null,
                cust != null ? cust.getName() : null,
                so != null ? so.getId() : null,
                so != null ? so.getOrderNumber() : null,
                lead.getConvertedAt(),
                lead.getItems().size(),
                items,
                activities,
                lead.getCustomFields() != null ? lead.getCustomFields() : java.util.Map.of(),
                lead.getVersion(),
                lead.getCreatedAt(),
                lead.getUpdatedAt()
        );
    }
}
