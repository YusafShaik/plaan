package com.mandren.security;

import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import com.mandren.entity.OrgRole;
import com.mandren.entity.Role;
import com.mandren.entity.User;

import java.util.Collection;
import java.util.List;

@Getter
public class CustomUserDetails implements UserDetails {

    private final Long id;
    private final String email;
    private final String password;
    private final Long organizationId;
    private final Role role;
    private final Long orgRoleId;
    private final String orgRoleName;
    private final List<String> allowedModules;
    private final List<String> permissions;
    private final boolean active;
    private final java.time.Instant tokensRevokedAt;
    private final Collection<? extends GrantedAuthority> authorities;

    public CustomUserDetails(User user) {
        this.id = user.getId();
        this.email = user.getEmail();
        this.password = user.getPasswordHash();
        this.organizationId = user.getOrganization().getId();
        this.role = user.getRole();
        OrgRole customRole = user.getOrgRole();
        boolean isAdmin = role == Role.ROLE_PLATFORM_ADMIN || role == Role.ROLE_ORG_ADMIN || role == Role.ROLE_ADMIN;
        List<String> resolvedPerms;
        if (!isAdmin && customRole != null && customRole.isActive()) {
            this.orgRoleId = customRole.getId();
            this.orgRoleName = customRole.getName();
            this.allowedModules = customRole.getAllowedModules() != null
                    ? List.copyOf(customRole.getAllowedModules())
                    : List.of();
            resolvedPerms = customRole.getPermissions() != null
                    ? List.copyOf(customRole.getPermissions())
                    : List.of();
        } else {
            this.orgRoleId = customRole != null ? customRole.getId() : null;
            this.orgRoleName = customRole != null ? customRole.getName() : null;
            this.allowedModules = null;
            resolvedPerms = RbacPermissions.defaultsForSystemRole(role);
        }
        this.permissions = resolvedPerms;
        // User must be active AND their parent organization must be active
        this.active = user.isActive() && (user.getOrganization() == null || user.getOrganization().isActive());
        this.tokensRevokedAt = user.getTokensRevokedAt();
        java.util.List<GrantedAuthority> auths = new java.util.ArrayList<>(1 + resolvedPerms.size());
        auths.add(new SimpleGrantedAuthority(user.getRole().name()));
        for (String perm : resolvedPerms) {
            auths.add(new SimpleGrantedAuthority(perm));
        }
        this.authorities = List.copyOf(auths);
    }

    public CustomUserDetails(Long id, String email, Long organizationId, Role role) {
        this.tokensRevokedAt = null;
        this.id = id;
        this.email = email;
        this.password = "";
        this.organizationId = organizationId;
        this.role = role;
        this.orgRoleId = null;
        this.orgRoleName = null;
        this.allowedModules = null;
        this.permissions = RbacPermissions.defaultsForSystemRole(role);
        this.active = true;
        java.util.List<GrantedAuthority> auths = new java.util.ArrayList<>(1 + this.permissions.size());
        auths.add(new SimpleGrantedAuthority(role.name()));
        for (String perm : this.permissions) {
            auths.add(new SimpleGrantedAuthority(perm));
        }
        this.authorities = List.copyOf(auths);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return active;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
