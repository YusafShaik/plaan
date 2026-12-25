package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.EngineeringProjectResponse;
import com.mandren.dto.response.EngineeringProjectResponse.*;
import com.mandren.dto.response.SalesInvoiceResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.EtoProjectService;
import com.mandren.service.ProductionJobCostingService;
import com.mandren.service.SalesInvoiceService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class EtoProjectServiceImpl implements EtoProjectService {
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final EngineeringProjectRepository projects;
    private final WbsTaskRepository tasks;
    private final ProjectBillingMilestoneRepository milestones;
    private final CustomerRepository customers;
    private final SalesOrderRepository salesOrders;
    private final PurchaseOrderRepository purchaseOrders;
    private final ProductionOrderRepository productionOrders;
    private final GoodsReceiptItemRepository receiptItems;
    private final ExpenseRepository expenses;
    private final SalesInvoiceRepository invoices;
    private final SalesInvoiceService invoiceService;
    private final ProductionJobCostingService jobCosting;

    @Override
    public List<EngineeringProjectResponse> listProjects(Long orgId, EngineeringProjectStatus status) {
        var results = status == null
                ? projects.findByOrganizationIdOrderByStartDateDescIdDesc(orgId)
                : projects.findByOrganizationIdAndStatusOrderByStartDateDescIdDesc(orgId, status);
        return results.stream().map(project -> summarize(project, false)).toList();
    }

    @Override
    public EngineeringProjectResponse getProject(Long orgId, Long id) {
        return summarize(findProject(orgId, id), true);
    }

    @Override
    @Transactional
    public EngineeringProjectResponse createProject(Long orgId, CreateEngineeringProjectRequest request) {
        Customer customer = customers.findByIdAndOrganizationId(request.customerId(), orgId)
                .orElseThrow(() -> missing("Customer", request.customerId()));
        String code = request.projectCode() == null || request.projectCode().isBlank()
                ? "ETO-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT)
                : request.projectCode().strip().toUpperCase(Locale.ROOT);
        if (projects.existsByOrganizationIdAndProjectCodeIgnoreCase(orgId, code)) {
            throw new IllegalArgumentException("A project already uses code " + code);
        }
        LocalDate start = request.startDate() == null ? LocalDate.now() : request.startDate();
        checkDates(start, request.targetEndDate());
        EngineeringProject project = projects.save(EngineeringProject.builder()
                .organization(customer.getOrganization()).customer(customer).projectCode(code)
                .projectName(request.projectName().strip()).contractValue(money(request.contractValue()))
                .startDate(start).targetEndDate(request.targetEndDate())
                .managerName(request.managerName()).notes(request.notes()).build());
        if (request.wbsTasks() != null) {
            request.wbsTasks().forEach(task -> saveTask(project, task));
        }
        if (request.milestones() != null) {
            request.milestones().forEach(milestone -> saveMilestone(project, milestone));
        }
        return summarize(project, true);
    }

    @Override
    @Transactional
    public EngineeringProjectResponse updateProjectStatus(Long orgId, Long id, EngineeringProjectStatus status) {
        EngineeringProject project = lockProject(orgId, id);
        project.setStatus(status);
        return summarize(project, true);
    }

    @Override
    @Transactional
    public EngineeringProjectResponse addWbsTask(Long orgId, Long id, WbsTaskRequest request) {
        EngineeringProject project = lockProject(orgId, id);
        saveTask(project, request);
        return summarize(project, true);
    }

    private void saveTask(EngineeringProject project, WbsTaskRequest request) {
        checkDates(request.plannedStartDate(), request.plannedEndDate());
        String code = request.wbsCode().strip();
        if (tasks.existsByProjectIdAndWbsCodeIgnoreCase(project.getId(), code)) {
            throw new IllegalArgumentException("This project already uses WBS code " + code);
        }
        tasks.save(WbsTask.builder().project(project).parentTask(findTask(project, request.parentTaskId()))
                .wbsCode(code).title(request.title().strip()).budgetedCost(money(request.budgetedCost()))
                .plannedStartDate(request.plannedStartDate()).plannedEndDate(request.plannedEndDate())
                .status(request.status() == null ? WbsTaskStatus.PENDING : request.status()).build());
    }

    @Override
    @Transactional
    public EngineeringProjectResponse updateWbsTaskStatus(Long orgId, Long id, Long taskId, WbsTaskStatus status) {
        EngineeringProject project = lockProject(orgId, id);
        findTask(project, taskId).setStatus(status);
        return summarize(project, true);
    }

    @Override
    @Transactional
    public EngineeringProjectResponse addMilestone(Long orgId, Long id, BillingMilestoneRequest request) {
        EngineeringProject project = lockProject(orgId, id);
        saveMilestone(project, request);
        return summarize(project, true);
    }

    private void saveMilestone(EngineeringProject project, BillingMilestoneRequest request) {
        BigDecimal percent = money(request.billingPercent());
        BigDecimal amount = request.billingAmount() == null
                ? money(project.getContractValue().multiply(percent).movePointLeft(2))
                : money(request.billingAmount());
        if (amount.signum() <= 0 || percent.compareTo(HUNDRED) > 0
                || (request.gstPercent() != null && (request.gstPercent().signum() < 0
                || request.gstPercent().compareTo(HUNDRED) > 0))) {
            throw new IllegalArgumentException("Enter a positive billing amount and percentages between 0 and 100");
        }
        var schedule = milestones.findByProjectIdOrderBySequenceNoAscIdAsc(project.getId());
        BigDecimal scheduled = schedule.stream().map(ProjectBillingMilestone::getBillingAmount)
                .reduce(amount, BigDecimal::add);
        if (scheduled.compareTo(project.getContractValue()) > 0) {
            throw new IllegalArgumentException("Scheduled milestone amounts exceed the contract value");
        }
        int sequence = request.sequenceNo() == null
                ? schedule.stream().mapToInt(ProjectBillingMilestone::getSequenceNo).max().orElse(0) + 1
                : request.sequenceNo();
        milestones.save(ProjectBillingMilestone.builder().project(project)
                .wbsTask(findTask(project, request.wbsTaskId())).sequenceNo(sequence)
                .title(request.title().strip()).billingPercent(percent).billingAmount(amount)
                .gstPercent(request.gstPercent()).dueDate(request.dueDate())
                .sacCode(request.sacCode() == null || request.sacCode().isBlank() ? "998314" : request.sacCode().strip())
                .build());
    }

    @Override
    @Transactional
    public SalesInvoiceResponse completeAndBillMilestone(Long orgId, Long id, Long milestoneId, boolean postImmediately) {
        EngineeringProject project = lockProject(orgId, id);
        ProjectBillingMilestone milestone = milestones.findByIdAndProjectId(milestoneId, id)
                .orElseThrow(() -> missing("Billing milestone", milestoneId));
        if (milestone.getSalesInvoice() != null) {
            SalesInvoice existing = milestone.getSalesInvoice();
            if (postImmediately && existing.getStatus() == SalesInvoiceStatus.DRAFT) {
                return invoiceService.postSalesInvoice(orgId, existing.getId());
            }
            return invoiceService.getSalesInvoiceById(orgId, existing.getId());
        }
        if (project.getStatus() == EngineeringProjectStatus.CANCELLED) {
            throw new IllegalStateException("Cannot bill a cancelled project");
        }
        SalesInvoice invoice = invoiceService.createMilestoneInvoice(milestone);
        milestone.setSalesInvoice(invoice);
        milestone.setCompletedAt(LocalDateTime.now());
        milestone.setStatus(ProjectMilestoneStatus.BILLED);
        return postImmediately ? invoiceService.postSalesInvoice(orgId, invoice.getId())
                : invoiceService.getSalesInvoiceById(orgId, invoice.getId());
    }

    @Override
    @Transactional
    public EngineeringProjectResponse linkOrderToProject(Long orgId, Long id, LinkOrderToProjectRequest request) {
        EngineeringProject project = lockProject(orgId, id);
        WbsTask task = findTask(project, request.wbsTaskId());
        Long taskId = task == null ? null : task.getId();
        Long orderId = request.orderId();
        switch (request.orderType()) {
            case "SALES_ORDER" -> {
                SalesOrder order = salesOrders.findByIdAndOrganizationIdForUpdate(orderId, orgId)
                        .orElseThrow(() -> missing("Sales order", orderId));
                checkLink(order.getProjectId(), id);
                if (!order.getCustomer().getId().equals(project.getCustomer().getId())) {
                    throw new IllegalArgumentException("The sales order customer must match the project customer");
                }
                checkCurrency(project, order.getCurrency());
                order.setProjectId(id);
                order.setWbsTaskId(taskId);
            }
            case "PURCHASE_ORDER" -> {
                PurchaseOrder order = purchaseOrders.findByIdAndOrganizationIdForUpdate(orderId, orgId)
                        .orElseThrow(() -> missing("Purchase order", orderId));
                checkLink(order.getProjectId(), id);
                checkCurrency(project, order.getCurrency());
                order.setProjectId(id);
                order.setWbsTaskId(taskId);
            }
            case "PRODUCTION_ORDER" -> {
                ProductionOrder order = productionOrders.findByIdAndOrganizationIdForUpdate(orderId, orgId)
                        .orElseThrow(() -> missing("Production order", orderId));
                checkLink(order.getProjectId(), id);
                order.setProjectId(id);
                order.setWbsTaskId(taskId);
            }
            case "EXPENSE" -> {
                Expense expense = expenses.findByIdAndOrganizationId(orderId, orgId)
                        .orElseThrow(() -> missing("Expense", orderId));
                checkLink(expense.getProjectId(), id);
                expense.setProjectId(id);
                expense.setWbsTaskId(taskId);
            }
            default -> throw new IllegalArgumentException("Unsupported project document type");
        }
        return summarize(project, true);
    }

    private EngineeringProjectResponse summarize(EngineeringProject project, boolean detail) {
        Long id = project.getId();
        Long orgId = project.getOrganization().getId();
        var projectTasks = tasks.findByProjectIdOrderBySortOrderAscIdAsc(id);
        var schedule = milestones.findByProjectIdOrderBySequenceNoAscIdAsc(id);
        List<LinkedOrderSummary> linked = new ArrayList<>();
        Map<Long, String> wbsCodes = new HashMap<>();
        Map<Long, List<WbsTask>> children = new HashMap<>();
        for (WbsTask task : projectTasks) {
            wbsCodes.put(task.getId(), task.getWbsCode());
            Long parent = task.getParentTask() == null ? null : task.getParentTask().getId();
            children.computeIfAbsent(parent, ignored -> new ArrayList<>()).add(task);
        }

        Map<Long, BigDecimal> commitments = new HashMap<>();
        Map<Long, BigDecimal> actuals = new HashMap<>();
        BigDecimal poSpend = BigDecimal.ZERO;
        BigDecimal moCost = BigDecimal.ZERO;
        BigDecimal expenseCost = BigDecimal.ZERO;
        BigDecimal billed = BigDecimal.ZERO;

        var purchases = purchaseOrders.findByOrganizationIdAndProjectIdOrderByIdAsc(orgId, id);
        var production = productionOrders.findByOrganizationIdAndProjectIdOrderByIdAsc(orgId, id);
        var projectExpenses = expenses.findByOrganizationIdAndProjectIdOrderByIdAsc(orgId, id);
        var openItemIds = purchases.stream().filter(EtoProjectServiceImpl::hasOpenCommitment)
                .flatMap(po -> po.getItems().stream()).map(PurchaseOrderItem::getId).toList();
        Map<Long, BigDecimal> received = new HashMap<>();
        if (!openItemIds.isEmpty()) {
            for (Object[] row : receiptItems.sumPostedReceivedQuantityByPoItemIds(openItemIds)) {
                received.put((Long) row[0], (BigDecimal) row[1]);
            }
        }
        for (PurchaseOrder po : purchases) {
            BigDecimal amount = money(po.getSubtotal());
            if (hasOpenCommitment(po)) {
                BigDecimal remaining = po.getItems().stream().map(item -> {
                    BigDecimal unreceived = item.getQuantity()
                            .subtract(received.getOrDefault(item.getId(), BigDecimal.ZERO)).max(BigDecimal.ZERO);
                    return item.getTaxableAmount().multiply(unreceived)
                            .divide(item.getQuantity(), 2, RoundingMode.HALF_UP);
                }).reduce(BigDecimal.ZERO, BigDecimal::add);
                poSpend = poSpend.add(remaining);
                commitments.merge(po.getWbsTaskId(), remaining, BigDecimal::add);
            }
            if (detail) linked.add(new LinkedOrderSummary("PURCHASE_ORDER", po.getId(), po.getPoNumber(),
                    po.getWbsTaskId(), wbsCodes.get(po.getWbsTaskId()), po.getSupplier().getName(),
                    po.getStatus().name(), amount, po.getOrderDate()));
        }
        for (ProductionOrder mo : production) {
            BigDecimal amount = money(jobCosting.getCurrentActualCost(mo));
            moCost = moCost.add(amount);
            actuals.merge(mo.getWbsTaskId(), amount, BigDecimal::add);
            if (detail) linked.add(new LinkedOrderSummary("PRODUCTION_ORDER", mo.getId(), mo.getOrderNumber(),
                    mo.getWbsTaskId(), wbsCodes.get(mo.getWbsTaskId()), mo.getProduct().getName(),
                    mo.getStatus().name(), amount, mo.getOrderDate()));
        }
        for (Expense expense : projectExpenses) {
            BigDecimal amount = money(expense.getAmount());
            if (expense.getStatus() == ExpenseStatus.POSTED) {
                expenseCost = expenseCost.add(amount);
                actuals.merge(expense.getWbsTaskId(), amount, BigDecimal::add);
            }
            if (detail) linked.add(new LinkedOrderSummary("EXPENSE", expense.getId(), expense.getExpenseNumber(),
                    expense.getWbsTaskId(), wbsCodes.get(expense.getWbsTaskId()), expense.getPaidTo(),
                    expense.getStatus().name(), amount, expense.getExpenseDate()));
        }
        var sales = salesOrders.findByOrganizationIdAndProjectIdOrderByIdAsc(orgId, id);
        var salesInvoices = invoices.findByOrganizationIdAndProjectIdOrderByIdAsc(orgId, id);
        if (detail) {
            for (SalesOrder so : sales) {
                linked.add(new LinkedOrderSummary("SALES_ORDER", so.getId(), so.getOrderNumber(), so.getWbsTaskId(),
                        wbsCodes.get(so.getWbsTaskId()), so.getCustomer().getName(), so.getStatus().name(),
                        so.getSubtotal(), so.getOrderDate()));
            }
        }
        for (SalesInvoice invoice : salesInvoices) {
            if (invoice.getStatus() == SalesInvoiceStatus.POSTED) {
                billed = billed.add(invoice.getSubtotal());
            }
            if (detail) linked.add(new LinkedOrderSummary("SALES_INVOICE", invoice.getId(), invoice.getInvoiceNumber(),
                    invoice.getWbsTaskId(), wbsCodes.get(invoice.getWbsTaskId()), project.getCustomer().getName(),
                    invoice.getStatus().name(), invoice.getSubtotal(), invoice.getInvoiceDate()));
        }

        // Job costs include consumed inventory. Count unreceived purchase commitments separately.
        BigDecimal totalCost = moCost.add(expenseCost).add(poSpend);
        BigDecimal budget = projectTasks.stream().map(WbsTask::getBudgetedCost).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal margin = project.getContractValue().subtract(budget.max(totalCost));
        BigDecimal marginPercent = project.getContractValue().signum() == 0 ? BigDecimal.ZERO
                : margin.multiply(HUNDRED).divide(project.getContractValue(), 2, RoundingMode.HALF_UP);
        List<WbsNodeResponse> nodes = new ArrayList<>();
        if (detail) {
            for (WbsTask root : children.getOrDefault(null, List.of())) {
                appendTask(root, 0, children, commitments, actuals, nodes);
            }
        }
        var milestoneRows = detail ? schedule.stream().map(this::milestoneResponse).toList() : List.<MilestoneResponse>of();
        int linkedCount = sales.size() + salesInvoices.size() + purchases.size() + production.size() + projectExpenses.size();
        return new EngineeringProjectResponse(id, project.getProjectCode(), project.getProjectName(),
                project.getCustomer().getId(), project.getCustomer().getCustomerCode(), project.getCustomer().getName(),
                project.getContractValue(), project.getStartDate(), project.getTargetEndDate(), project.getStatus(),
                project.getManagerName(), project.getNotes(), budget, poSpend, moCost, expenseCost, totalCost,
                billed, margin, marginPercent, projectTasks.size(), schedule.size(), linkedCount,
                project.getCreatedAt(), nodes, milestoneRows, linked);
    }

    private record TaskTotals(BigDecimal budget, BigDecimal committed, BigDecimal actual) {}

    private TaskTotals appendTask(WbsTask task, int depth, Map<Long, List<WbsTask>> children,
                                   Map<Long, BigDecimal> commitments, Map<Long, BigDecimal> actuals,
                                   List<WbsNodeResponse> nodes) {
        Long id = task.getId();
        BigDecimal budget = task.getBudgetedCost();
        BigDecimal committed = commitments.getOrDefault(id, BigDecimal.ZERO);
        BigDecimal actual = actuals.getOrDefault(id, BigDecimal.ZERO);
        int index = nodes.size();
        nodes.add(null);
        for (WbsTask child : children.getOrDefault(id, List.of())) {
            TaskTotals totals = appendTask(child, depth + 1, children, commitments, actuals, nodes);
            budget = budget.add(totals.budget());
            committed = committed.add(totals.committed());
            actual = actual.add(totals.actual());
        }
        nodes.set(index, new WbsNodeResponse(id, task.getParentTask() == null ? null : task.getParentTask().getId(),
                task.getWbsCode(), task.getTitle(), task.getBudgetedCost(), budget, committed, actual,
                task.getPlannedStartDate(), task.getPlannedEndDate(), task.getStatus(), depth));
        return new TaskTotals(budget, committed, actual);
    }

    private MilestoneResponse milestoneResponse(ProjectBillingMilestone milestone) {
        WbsTask task = milestone.getWbsTask();
        SalesInvoice invoice = milestone.getSalesInvoice();
        return new MilestoneResponse(milestone.getId(), task == null ? null : task.getId(),
                task == null ? null : task.getWbsCode(), milestone.getSequenceNo(), milestone.getTitle(),
                milestone.getBillingPercent(), milestone.getBillingAmount(), milestone.getGstPercent(),
                milestone.getSacCode(), milestone.getDueDate(), milestone.getStatus(),
                invoice == null ? null : invoice.getId(), invoice == null ? null : invoice.getInvoiceNumber(),
                milestone.getCompletedAt());
    }

    private EngineeringProject findProject(Long orgId, Long id) {
        return projects.findByIdAndOrganizationId(id, orgId).orElseThrow(() -> missing("Project", id));
    }

    private EngineeringProject lockProject(Long orgId, Long id) {
        return projects.findForUpdate(id, orgId).orElseThrow(() -> missing("Project", id));
    }

    private WbsTask findTask(EngineeringProject project, Long taskId) {
        return taskId == null ? null : tasks.findByIdAndProjectId(taskId, project.getId())
                .orElseThrow(() -> missing("WBS task", taskId));
    }

    private static void checkLink(Long existingProjectId, Long projectId) {
        if (existingProjectId != null && !existingProjectId.equals(projectId)) {
            throw new IllegalStateException("This document already belongs to another project");
        }
    }

    private static void checkCurrency(EngineeringProject project, String currency) {
        if (!project.getOrganization().getBaseCurrency().equalsIgnoreCase(currency)) {
            throw new IllegalArgumentException("The order currency must match the organization's base currency");
        }
    }

    private static boolean hasOpenCommitment(PurchaseOrder order) {
        return order.getStatus() == PurchaseOrderStatus.ISSUED || order.getStatus() == PurchaseOrderStatus.PARTIALLY_RECEIVED;
    }

    private static void checkDates(LocalDate start, LocalDate end) {
        if (start != null && end != null && end.isBefore(start)) {
            throw new IllegalArgumentException("End date must be on or after the start date");
        }
    }

    private static BigDecimal money(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value).setScale(2, RoundingMode.HALF_UP);
    }

    private static ResourceNotFoundException missing(String type, Long id) {
        return new ResourceNotFoundException(type + " not found with id: " + id);
    }
}
