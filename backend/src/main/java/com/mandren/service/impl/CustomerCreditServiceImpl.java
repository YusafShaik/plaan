package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.UpdateCustomerCreditRequest;
import com.mandren.dto.response.CustomerCreditSummaryResponse;
import com.mandren.dto.response.CustomerInterestChargeResponse;
import com.mandren.entity.Customer;
import com.mandren.entity.CustomerInterestCharge;
import com.mandren.entity.SalesInvoice;
import com.mandren.entity.SalesOrder;
import com.mandren.entity.SalesOrderStatus;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.CustomerInterestChargeRepository;
import com.mandren.repository.CustomerRepository;
import com.mandren.repository.SalesInvoiceRepository;
import com.mandren.repository.SalesOrderRepository;
import com.mandren.service.CustomerCreditService;
import com.mandren.service.OrganizationConfigService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CustomerCreditServiceImpl implements CustomerCreditService {

    private static final List<SalesOrderStatus> OPEN_SO_STATUSES =
            List.of(SalesOrderStatus.CONFIRMED, SalesOrderStatus.PARTIALLY_DISPATCHED);
    private static final Set<String> VALID_ENFORCEMENTS = Set.of("NONE", "WARN", "BLOCK");
    private static final BigDecimal DAYS_IN_YEAR = new BigDecimal("365");
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final CustomerRepository customerRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final SalesInvoiceRepository salesInvoiceRepository;
    private final CustomerInterestChargeRepository interestChargeRepository;
    private final OrganizationConfigService organizationConfigService;

    @Override
    @Transactional(readOnly = true)
    public List<CustomerCreditSummaryResponse> getCustomerCreditSummaries(Long orgId, String search) {
        String q = search != null ? search.trim().toLowerCase() : "";
        return customerRepository.findAll(
                        (root, query, cb) -> cb.equal(root.get("organization").get("id"), orgId),
                        Sort.by(Sort.Direction.ASC, "name"))
                .stream()
                .filter(c -> q.isEmpty()
                        || c.getName().toLowerCase().contains(q)
                        || c.getCustomerCode().toLowerCase().contains(q))
                .map(c -> computeSummary(orgId, c))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public CustomerCreditSummaryResponse getCustomerCreditSummary(Long orgId, Long customerId) {
        Customer customer = customerRepository.findByIdAndOrganizationId(customerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + customerId));
        return computeSummary(orgId, customer);
    }

    @Override
    @Transactional
    public CustomerCreditSummaryResponse updateCreditTerms(Long orgId, Long customerId, UpdateCustomerCreditRequest request) {
        Customer customer = customerRepository.findByIdAndOrganizationId(customerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + customerId));

        if (request.creditEnforcement() != null && !request.creditEnforcement().isBlank()) {
            String mode = request.creditEnforcement().trim().toUpperCase();
            if (!VALID_ENFORCEMENTS.contains(mode)) {
                throw new IllegalArgumentException("Invalid creditEnforcement: " + mode);
            }
            customer.setCreditEnforcement(mode);
        }
        customer.setCreditLimit(request.creditLimit());
        customer.setCreditDays(request.creditDays());
        customer.setInterestRatePercent(request.interestRatePercent());
        customer.setGraceDays(request.graceDays());

        return computeSummary(orgId, customerRepository.save(customer));
    }

    @Override
    @Transactional(readOnly = true)
    public void validateCreditForOrder(Long orgId, Long customerId, BigDecimal orderAmount) {
        Customer customer = customerRepository.findByIdAndOrganizationId(customerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + customerId));

        BigDecimal limit = customer.getCreditLimit();
        if (limit == null || limit.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        String mode = customer.getCreditEnforcement() != null && !customer.getCreditEnforcement().isBlank()
                ? customer.getCreditEnforcement().toUpperCase()
                : organizationConfigService.getFlowPolicies(orgId).getCreditCheckMode();

        if (!"BLOCK".equalsIgnoreCase(mode)) {
            return;
        }

        CustomerCreditSummaryResponse summary = computeSummary(orgId, customer);
        BigDecimal projected = summary.creditUsed().add(orderAmount != null ? orderAmount : BigDecimal.ZERO);
        if (projected.compareTo(limit) > 0) {
            throw new IllegalStateException(String.format(
                    "Customer '%s' exceeds credit limit (%s). Used: %s, Order: %s, Limit: %s.",
                    customer.getName(), limit, summary.creditUsed(), orderAmount, limit));
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<CustomerInterestChargeResponse> getInterestCharges(Long orgId, Long customerId) {
        List<CustomerInterestCharge> list = customerId != null
                ? interestChargeRepository.findByOrganizationIdAndCustomerIdOrderByAsOfDateDescIdDesc(orgId, customerId)
                : interestChargeRepository.findByOrganizationIdOrderByAsOfDateDescIdDesc(orgId);
        return list.stream().map(this::mapCharge).toList();
    }

    @Override
    @Transactional
    public List<CustomerInterestChargeResponse> calculateOverdueInterest(
            Long orgId,
            Long customerId,
            LocalDate asOfDate,
            String notes) {
        Customer customer = customerRepository.findByIdAndOrganizationId(customerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + customerId));

        BigDecimal rate = customer.getInterestRatePercent();
        if (rate == null || rate.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Customer has no overdue interest rate configured.");
        }

        LocalDate calcDate = asOfDate != null ? asOfDate : LocalDate.now();
        int grace = customer.getGraceDays() != null ? Math.max(0, customer.getGraceDays()) : 0;
        int defaultTerms = customer.getCreditDays() != null ? Math.max(0, customer.getCreditDays()) : 0;

        List<SalesInvoice> outstanding = salesInvoiceRepository
                .findPostedOutstandingByOrganizationIdAndCustomerId(orgId, customerId);
        List<CustomerInterestCharge> created = new ArrayList<>();

        for (SalesInvoice inv : outstanding) {
            LocalDate dueDate = inv.getPaymentDueDate() != null
                    ? inv.getPaymentDueDate()
                    : inv.getInvoiceDate().plusDays(defaultTerms);
            LocalDate graceCutoff = dueDate.plusDays(grace);
            if (!calcDate.isAfter(graceCutoff)) {
                continue;
            }
            if (interestChargeRepository.existsByOrganizationIdAndSalesInvoiceIdAndAsOfDateAndStatusNot(
                    orgId, inv.getId(), calcDate, "WAIVED")) {
                continue;
            }

            int overdueDays = (int) ChronoUnit.DAYS.between(dueDate, calcDate);
            BigDecimal principal = inv.getOutstandingAmount();
            BigDecimal interest = principal
                    .multiply(rate)
                    .multiply(BigDecimal.valueOf(overdueDays))
                    .divide(HUNDRED.multiply(DAYS_IN_YEAR), 2, RoundingMode.HALF_UP);

            if (interest.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            CustomerInterestCharge charge = interestChargeRepository.save(CustomerInterestCharge.builder()
                    .organization(customer.getOrganization())
                    .customer(customer)
                    .salesInvoice(inv)
                    .asOfDate(calcDate)
                    .overdueDays(overdueDays)
                    .principalAmount(principal)
                    .ratePercent(rate)
                    .interestAmount(interest)
                    .status("ACCRUED")
                    .notes(notes != null && !notes.isBlank() ? notes.trim() : null)
                    .build());
            created.add(charge);
        }

        return created.stream().map(this::mapCharge).toList();
    }

    @Override
    @Transactional
    public CustomerInterestChargeResponse waiveInterestCharge(Long orgId, Long chargeId) {
        CustomerInterestCharge charge = interestChargeRepository.findByIdAndOrganizationId(chargeId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Interest charge not found with id: " + chargeId));
        charge.setStatus("WAIVED");
        return mapCharge(interestChargeRepository.save(charge));
    }

    private CustomerCreditSummaryResponse computeSummary(Long orgId, Customer customer) {
        List<SalesInvoice> outstandingInvoices = salesInvoiceRepository
                .findPostedOutstandingByOrganizationIdAndCustomerId(orgId, customer.getId());
        BigDecimal invoiceOutstanding = outstandingInvoices.stream()
                .map(SalesInvoice::getOutstandingAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        LocalDate today = LocalDate.now();
        int defaultTerms = customer.getCreditDays() != null ? Math.max(0, customer.getCreditDays()) : 0;
        long overdueCount = outstandingInvoices.stream()
                .filter(inv -> {
                    LocalDate due = inv.getPaymentDueDate() != null
                            ? inv.getPaymentDueDate()
                            : inv.getInvoiceDate().plusDays(defaultTerms);
                    return today.isAfter(due);
                })
                .count();

        List<SalesOrder> openOrders = salesOrderRepository
                .findByOrganizationIdAndCustomerIdAndStatusIn(orgId, customer.getId(), OPEN_SO_STATUSES);
        BigDecimal openOrderCommitment = BigDecimal.ZERO;
        for (SalesOrder so : openOrders) {
            BigDecimal invoiced = salesInvoiceRepository
                    .sumPostedTotalByOrganizationIdAndSalesOrderId(orgId, so.getId());
            BigDecimal remaining = so.getTotalAmount().subtract(invoiced != null ? invoiced : BigDecimal.ZERO);
            if (remaining.compareTo(BigDecimal.ZERO) > 0) {
                openOrderCommitment = openOrderCommitment.add(remaining);
            }
        }

        BigDecimal creditUsed = invoiceOutstanding.add(openOrderCommitment);
        BigDecimal limit = customer.getCreditLimit();
        BigDecimal available = limit != null && limit.compareTo(BigDecimal.ZERO) > 0
                ? limit.subtract(creditUsed)
                : null;

        BigDecimal accruedInterest = interestChargeRepository
                .findByOrganizationIdAndCustomerIdOrderByAsOfDateDescIdDesc(orgId, customer.getId())
                .stream()
                .filter(ch -> !"WAIVED".equalsIgnoreCase(ch.getStatus()))
                .map(CustomerInterestCharge::getInterestAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new CustomerCreditSummaryResponse(
                customer.getId(),
                customer.getCustomerCode(),
                customer.getName(),
                limit,
                customer.getCreditDays(),
                customer.getInterestRatePercent(),
                customer.getGraceDays(),
                customer.getCreditEnforcement(),
                openOrderCommitment,
                invoiceOutstanding,
                creditUsed,
                available,
                accruedInterest,
                overdueCount
        );
    }

    private CustomerInterestChargeResponse mapCharge(CustomerInterestCharge ch) {
        return new CustomerInterestChargeResponse(
                ch.getId(),
                ch.getCustomer().getId(),
                ch.getCustomer().getCustomerCode(),
                ch.getCustomer().getName(),
                ch.getSalesInvoice().getId(),
                ch.getSalesInvoice().getInvoiceNumber(),
                ch.getAsOfDate(),
                ch.getOverdueDays(),
                ch.getPrincipalAmount(),
                ch.getRatePercent(),
                ch.getInterestAmount(),
                ch.getStatus(),
                ch.getNotes()
        );
    }
}
