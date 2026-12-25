package com.mandren.config;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@RequiredArgsConstructor
public class WebMvcConfig implements WebMvcConfigurer {

    private final ModuleGuardInterceptor moduleGuardInterceptor;
    private final PdfTemplateInterceptor pdfTemplateInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(moduleGuardInterceptor).addPathPatterns("/api/v1/**", "/api/scheduling/**");
        registry.addInterceptor(pdfTemplateInterceptor).addPathPatterns("/api/v1/**");
    }
}
