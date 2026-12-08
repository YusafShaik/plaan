package si.plaan.dto.request;

public record ApprovalDecisionRequest(
    String comments,
    Long stepId
) {
    public ApprovalDecisionRequest(String comments) {
        this(comments, null);
    }
}
