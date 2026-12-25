package com.mandren.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import com.mandren.entity.Role;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.OrganizationConfigService;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class ModuleGuardInterceptor implements HandlerInterceptor {

    private static final Map<String, String> PREFIX_TO_MODULE = Map.ofEntries(
            Map.entry("/api/v1/crm", "CRM"),
            Map.entry("/api/v1/master-data", "MASTER_DATA"),
            Map.entry("/api/v1/procurement", "PROCUREMENT"),
            Map.entry("/api/v1/inventory", "INVENTORY"),
            Map.entry("/api/v1/manufacturing", "MANUFACTURING"),
            Map.entry("/api/v1/mrp", "MANUFACTURING"),
            Map.entry("/api/v1/scheduling", "MANUFACTURING"),
            Map.entry("/api/scheduling", "MANUFACTURING"),
            Map.entry("/api/v1/projects", "MANUFACTURING"),
            Map.entry("/api/v1/quality", "QUALITY"),
            Map.entry("/api/v1/sales", "SALES"),
            Map.entry("/api/v1/dispatch", "DISPATCH"),
            Map.entry("/api/v1/finance", "FINANCE"),
            Map.entry("/api/v1/accounting", "FINANCE"),
            Map.entry("/api/v1/maintenance", "MAINTENANCE"),
            Map.entry("/api/v1/reports", "REPORTS")
    );

    private final OrganizationConfigService organizationConfigService;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof CustomUserDetails details)) {
            return true;
        }
        if (details.getRole() == Role.ROLE_PLATFORM_ADMIN) {
            return true;
        }
        String path = request.getRequestURI();
        for (Map.Entry<String, String> entry : PREFIX_TO_MODULE.entrySet()) {
            String prefix = entry.getKey();
            if (path.equals(prefix) || path.startsWith(prefix + "/")) {
                String moduleKey = entry.getValue();
                if (!organizationConfigService.isModuleEnabled(details.getOrganizationId(), moduleKey)) {
                    throw new AccessDeniedException("Module '" + moduleKey + "' is not enabled for your organization.");
                }
                if (details.getAllowedModules() != null && !details.getAllowedModules().contains(moduleKey)) {
                    throw new AccessDeniedException("Your role does not have access to module '" + moduleKey + "'.");
                }
                break;
            }
        }
        return true;
    }
}
