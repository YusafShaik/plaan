package si.plaan.dto.response;

import si.plaan.entity.Role;

import java.util.List;

public record UserSummaryResponse(
    Long id,
    String email,
    String fullName,
    Role role,
    Long organizationId,
    Long orgRoleId,
    String orgRoleName,
    List<String> allowedModules
) {
    public UserSummaryResponse(Long id, String email, String fullName, Role role, Long organizationId) {
        this(id, email, fullName, role, organizationId, null, null, null);
    }
}
