package com.mandren.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.Organization;
import com.mandren.entity.Role;
import com.mandren.entity.User;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.UserRepository;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Slf4j
@Component
@Profile("prod")
@ConditionalOnProperty(name = "app.bootstrap-platform-admin", havingValue = "true")
@RequiredArgsConstructor
public class PlatformAdminBootstrap implements CommandLineRunner {

    private final OrganizationRepository organizations;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    @Value("${PLATFORM_ADMIN_EMAIL}")
    private String email;

    @Value("${PLATFORM_ADMIN_PASSWORD}")
    private String password;

    @Override
    @Transactional
    public void run(String... args) {
        if (users.existsByRole(Role.ROLE_PLATFORM_ADMIN)) {
            log.info("Platform administrator already exists. Remove the bootstrap settings.");
            return;
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        int passwordBytes = password.getBytes(StandardCharsets.UTF_8).length;
        if (!normalizedEmail.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+") || normalizedEmail.length() > 120
                || password.isBlank() || password.length() < 16 || passwordBytes > 72) {
            throw new IllegalStateException("Provide a valid platform email and a strong password of at least 16 characters and at most 72 bytes.");
        }

        Organization platform = organizations.findBySlug("plaan-platform").orElseGet(() -> organizations.save(
                Organization.builder()
                        .name("Mandren Platform Administration")
                        .slug("plaan-platform")
                        .country("Global")
                        .baseCurrency("USD")
                        .timeZone("UTC")
                        .active(true)
                        .build()));
        users.save(User.builder()
                .organization(platform)
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(password))
                .fullName("Platform Administrator")
                .role(Role.ROLE_PLATFORM_ADMIN)
                .active(true)
                .build());
        log.info("Initial platform administrator created. Remove the bootstrap settings.");
    }
}
