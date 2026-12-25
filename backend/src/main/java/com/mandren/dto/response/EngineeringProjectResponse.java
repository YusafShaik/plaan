package com.mandren.dto.response;

import com.mandren.entity.EngineeringProjectStatus;
import com.mandren.entity.ProjectMilestoneStatus;
import com.mandren.entity.WbsTaskStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record EngineeringProjectResponse(
        Long id,
        String projectCode,
        String projectName,
        Long customerId,
        String customerCode,
        String customerName,
        BigDecimal contractValue,
        LocalDate startDate,
        LocalDate targetEndDate,
        EngineeringProjectStatus status,
        String managerName,
        String notes,
        BigDecimal totalBudgetCost,
        BigDecimal committedPoSpend,
        BigDecimal actualMoCost,
        BigDecimal actualExpenseCost,
        BigDecimal totalActualAndCommittedCost,
        BigDecimal billedToDate,
        BigDecimal projectedMarginAmount,
        BigDecimal projectedMarginPercent,
        int wbsTaskCount,
        int milestoneCount,
        int linkedOrderCount,
        LocalDateTime createdAt,
        List<WbsNodeResponse> wbsTasks,
        List<MilestoneResponse> milestones,
        List<LinkedOrderSummary> linkedOrders
) {
    public record WbsNodeResponse(
            Long id,
            Long parentTaskId,
            String wbsCode,
            String title,
            BigDecimal budgetedCost,
            BigDecimal rolledUpBudgetCost,
            BigDecimal committedCost,
            BigDecimal actualCost,
            LocalDate plannedStartDate,
            LocalDate plannedEndDate,
            WbsTaskStatus status,
            int depth
    ) {}

    public record MilestoneResponse(
            Long id,
            Long wbsTaskId,
            String wbsCode,
            Integer sequenceNo,
            String title,
            BigDecimal billingPercent,
            BigDecimal billingAmount,
            BigDecimal gstPercent,
            String sacCode,
            LocalDate dueDate,
            ProjectMilestoneStatus status,
            Long salesInvoiceId,
            String salesInvoiceNumber,
            LocalDateTime completedAt
    ) {}

    public record LinkedOrderSummary(
            String orderType,
            Long orderId,
            String orderNumber,
            Long wbsTaskId,
            String wbsCode,
            String partnerOrProduct,
            String status,
            BigDecimal amountOrCost,
            LocalDate orderDate
    ) {}
}
