package si.plaan.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import si.plaan.entity.OrganizationConfig;
import si.plaan.repository.OrganizationConfigRepository;
import si.plaan.security.CustomUserDetails;
import si.plaan.util.LinearPdfBuilder;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class PdfTemplateInterceptor implements HandlerInterceptor {

    private final OrganizationConfigRepository configRepository;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String uri = request.getRequestURI();
        if (uri == null || !uri.endsWith("/pdf")) {
            return true;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof CustomUserDetails user && user.getOrganizationId() != null) {
            configRepository.findByOrganizationId(user.getOrganizationId())
                    .map(OrganizationConfig::getWorkspaceSettings)
                    .map(OrganizationConfig.WorkspaceSettings::getPdfTemplates)
                    .ifPresent(LinearPdfBuilder::setActiveTemplates);
        }
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        LinearPdfBuilder.clearActiveTemplates();
    }

    public static Map<String, OrganizationConfig.PdfTemplateConfig> emptyTemplates() {
        return Map.of();
    }
}
