package com.mandren.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateCustomerRequest;
import com.mandren.dto.request.UpdateCustomerRequest;
import com.mandren.dto.response.CustomerResponse;
import com.mandren.dto.response.CustomerSummaryResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.Customer;
import com.mandren.entity.Organization;
import com.mandren.entity.PriceList;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.CustomerRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.CustomerService;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class CustomerServiceImpl implements CustomerService {

    private final CustomerRepository customerRepository;
    private final OrganizationRepository organizationRepository;
    private final com.mandren.repository.PriceListRepository priceListRepository;
    private final com.mandren.repository.SalesOrderRepository salesOrderRepository;
    private final com.mandren.service.CustomFieldService customFieldService;

    private static final String CUSTOMER_PREFIX = "CUS-";
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");

    @Override
    @Transactional(readOnly = true)
    public PageResponse<CustomerResponse> getCustomers(Long orgId, String search, Boolean active, Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<Customer> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate nameLike = cb.like(cb.lower(root.get("name")), pattern);
                Predicate codeLike = cb.like(cb.lower(root.get("customerCode")), pattern);
                Predicate contactLike = cb.like(cb.lower(root.get("contactPerson")), pattern);
                Predicate phoneLike = cb.like(cb.lower(root.get("phone")), pattern);
                Predicate emailLike = cb.like(cb.lower(root.get("email")), pattern);
                Predicate taxIdLike = cb.like(cb.lower(root.get("taxId")), pattern);
                predicates.add(cb.or(nameLike, codeLike, contactLike, phoneLike, emailLike, taxIdLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Customer> customerPage = customerRepository.findAll(spec, pageable);
        return PageResponse.from(customerPage.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public CustomerResponse getCustomerById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Customer customer = customerRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + id));
        return mapToResponse(customer);
    }

    @Override
    @Transactional(readOnly = true)
    public CustomerSummaryResponse getSummary(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        long total = customerRepository.countByOrganizationId(orgId);
        long active = customerRepository.countByOrganizationIdAndActive(orgId, true);
        long inactive = total - active;
        return new CustomerSummaryResponse(total, active, inactive);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextCustomerCode(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = customerRepository.findMaxCustomerNumberByOrganizationId(orgId);
        return String.format("%s%03d", CUSTOMER_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional
    public CustomerResponse createCustomer(Long orgId, CreateCustomerRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        validateRequiredFields(request.name(), request.phone());

        String finalCode;
        if (request.customerCode() != null && !request.customerCode().trim().isBlank()) {
            finalCode = request.customerCode().trim().toUpperCase();
        } else {
            finalCode = getNextCustomerCode(orgId);
        }

        if (customerRepository.existsByOrganizationIdAndCustomerCodeIgnoreCase(orgId, finalCode)) {
            throw new IllegalArgumentException("Customer code '" + finalCode + "' is already registered in this organization");
        }

        validateEmail(request.email());

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        Customer customer = Customer.builder()
                .organization(org)
                .customerCode(finalCode)
                .name(request.name().trim())
                .contactPerson(cleanString(request.contactPerson()))
                .phone(cleanString(request.phone()))
                .email(cleanString(request.email()))
                .billingAddress(cleanString(request.billingAddress()))
                .shippingAddress(cleanString(request.shippingAddress()))
                .taxId(request.taxId() != null && !request.taxId().isBlank() ? request.taxId().trim().toUpperCase() : null)
                .active(request.active() == null || request.active())
                .creditLimit(request.creditLimit())
                .creditDays(request.creditDays())
                .interestRatePercent(request.interestRatePercent())
                .graceDays(request.graceDays())
                .creditEnforcement(request.creditEnforcement() != null && !request.creditEnforcement().isBlank()
                        ? request.creditEnforcement().trim().toUpperCase() : null)
                .priceList(resolvePriceList(orgId, request.priceListId()))
                .parentCustomer(resolveParentCustomer(orgId, null, request.parentCustomerId()))
                .territory(cleanString(request.territory()))
                .customFields(customFieldService.validateAndNormalize(orgId, "CUSTOMER", request.customFields()))
                .build();

        Customer saved = customerRepository.save(customer);
        log.info("Customer created: id={}, code={}, name={}, orgId={}", saved.getId(), saved.getCustomerCode(), saved.getName(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public CustomerResponse updateCustomer(Long orgId, Long id, UpdateCustomerRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        validateRequiredFields(request.name(), request.phone());

        Customer customer = customerRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + id));

        validateEmail(request.email());

        customer.setName(request.name().trim());
        customer.setContactPerson(cleanString(request.contactPerson()));
        customer.setPhone(cleanString(request.phone()));
        customer.setEmail(cleanString(request.email()));
        customer.setBillingAddress(cleanString(request.billingAddress()));
        customer.setShippingAddress(cleanString(request.shippingAddress()));
        customer.setTaxId(request.taxId() != null && !request.taxId().isBlank() ? request.taxId().trim().toUpperCase() : null);

        if (request.active() != null) {
            customer.setActive(request.active());
        }
        if (request.creditLimit() != null) {
            customer.setCreditLimit(request.creditLimit());
        }
        if (request.creditDays() != null) {
            customer.setCreditDays(request.creditDays());
        }
        if (request.interestRatePercent() != null) {
            customer.setInterestRatePercent(request.interestRatePercent());
        }
        if (request.graceDays() != null) {
            customer.setGraceDays(request.graceDays());
        }
        if (request.creditEnforcement() != null && !request.creditEnforcement().isBlank()) {
            customer.setCreditEnforcement(request.creditEnforcement().trim().toUpperCase());
        }
        // null clears; explicit id assigns
        customer.setPriceList(resolvePriceList(orgId, request.priceListId()));
        customer.setParentCustomer(resolveParentCustomer(orgId, id, request.parentCustomerId()));
        customer.setTerritory(cleanString(request.territory()));
        if (request.customFields() != null) {
            customer.setCustomFields(customFieldService.validateAndNormalize(orgId, "CUSTOMER", request.customFields()));
        }

        Customer saved = customerRepository.save(customer);
        log.info("Customer updated: id={}, code={}, orgId={}", saved.getId(), saved.getCustomerCode(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public CustomerResponse toggleStatus(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Customer customer = customerRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + id));

        customer.setActive(!customer.isActive());
        Customer saved = customerRepository.save(customer);
        log.info("Customer status toggled: id={}, code={}, active={}", saved.getId(), saved.getCustomerCode(), saved.isActive());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void deleteCustomer(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Customer customer = customerRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + id));

        if (salesOrderRepository.existsByOrganizationIdAndCustomerId(orgId, id)) {
            throw new IllegalStateException("Customer cannot be deleted because it is referenced in sales transactions.");
        }

        customerRepository.delete(customer);
        log.info("Customer deleted: id={}, code={}, orgId={}", customer.getId(), customer.getCustomerCode(), orgId);
    }

    private void validateRequiredFields(String name, String phone) {
        if (name == null || name.trim().isBlank()) {
            throw new IllegalArgumentException("Customer name is required");
        }
        if (phone == null || phone.trim().isBlank()) {
            throw new IllegalArgumentException("Mobile number is required");
        }
    }

    private void validateEmail(String email) {
        if (email != null && !email.trim().isBlank()) {
            String trimmed = email.trim();
            if (!EMAIL_PATTERN.matcher(trimmed).matches()) {
                throw new IllegalArgumentException("Invalid email format: '" + trimmed + "'");
            }
        }
    }

    private String cleanString(String s) {
        if (s == null || s.trim().isBlank()) {
            return null;
        }
        return s.trim();
    }

    private PriceList resolvePriceList(Long orgId, Long priceListId) {
        if (priceListId == null) {
            return null;
        }
        return priceListRepository.findByIdAndOrganizationId(priceListId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Price list not found with id: " + priceListId));
    }

    // shortcut: no deep cycle walk — only blocks self-parent; upgrade if multi-level trees get edits
    private Customer resolveParentCustomer(Long orgId, Long selfId, Long parentCustomerId) {
        if (parentCustomerId == null) {
            return null;
        }
        if (selfId != null && selfId.equals(parentCustomerId)) {
            throw new IllegalArgumentException("Customer cannot be its own parent");
        }
        return customerRepository.findByIdAndOrganizationId(parentCustomerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent customer not found with id: " + parentCustomerId));
    }

    private CustomerResponse mapToResponse(Customer c) {
        PriceList pl = c.getPriceList();
        Customer parent = c.getParentCustomer();
        return new CustomerResponse(
                c.getId(),
                c.getCustomerCode(),
                c.getName(),
                c.getContactPerson(),
                c.getPhone(),
                c.getEmail(),
                c.getBillingAddress(),
                c.getShippingAddress(),
                c.getTaxId(),
                c.isActive(),
                c.getCreditLimit(),
                c.getCreditDays(),
                c.getInterestRatePercent(),
                c.getGraceDays(),
                c.getCreditEnforcement(),
                pl != null ? pl.getId() : null,
                pl != null ? pl.getCode() : null,
                pl != null ? pl.getName() : null,
                parent != null ? parent.getId() : null,
                parent != null ? parent.getCustomerCode() : null,
                parent != null ? parent.getName() : null,
                c.getTerritory(),
                c.getCustomFields() != null ? c.getCustomFields() : java.util.Map.of(),
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }
}

