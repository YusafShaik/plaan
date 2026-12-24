-- Allow SKIPPED status on approval_steps so any one approver in a step can satisfy that step
-- and close sibling pending entries in the same step_order.

ALTER TABLE approval_steps
    DROP CONSTRAINT IF EXISTS approval_steps_status_check;
ALTER TABLE approval_steps
    ADD CONSTRAINT approval_steps_status_check
    CHECK (status IN ('WAITING', 'PENDING', 'APPROVED', 'REJECTED', 'SKIPPED'));
