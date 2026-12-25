package com.mandren.dto.request;

public record ApprovalDecisionRequest(
    String comments,
    Long stepId
) {
    public ApprovalDecisionRequest(String comments) {
        this(comments, null);
    }
}
