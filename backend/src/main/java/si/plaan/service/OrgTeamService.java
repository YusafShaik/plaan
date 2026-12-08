package si.plaan.service;

import si.plaan.dto.request.SaveOrgRoleRequest;
import si.plaan.dto.request.SaveOrgUserRequest;
import si.plaan.dto.response.OrgRoleResponse;
import si.plaan.dto.response.OrgUserResponse;

import java.util.List;

public interface OrgTeamService {

    List<OrgRoleResponse> getRoles(Long orgId);

    OrgRoleResponse createRole(Long orgId, SaveOrgRoleRequest request);

    OrgRoleResponse updateRole(Long orgId, Long roleId, SaveOrgRoleRequest request);

    void deleteRole(Long orgId, Long roleId);

    List<OrgUserResponse> getUsers(Long orgId);

    OrgUserResponse createUser(Long orgId, SaveOrgUserRequest request);

    OrgUserResponse updateUser(Long orgId, Long userId, SaveOrgUserRequest request, Long actorUserId);
}
