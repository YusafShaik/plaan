package com.mandren.service;

import com.mandren.dto.request.SaveOrgRoleRequest;
import com.mandren.dto.request.SaveOrgUserRequest;
import com.mandren.dto.response.OrgRoleResponse;
import com.mandren.dto.response.OrgUserResponse;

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
