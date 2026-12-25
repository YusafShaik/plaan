package com.mandren.service.impl;

import jakarta.mail.MessagingException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.security.CustomUserDetails;
import com.mandren.security.JwtTokenProvider;
import com.mandren.service.AuthService;
import com.mandren.service.ObjectStorageService;
import com.mandren.service.PasswordResetMailer;
import com.mandren.service.ResendEmailClient;
import com.mandren.util.TotpUtil;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private static final int REFRESH_TTL_DAYS = 30;
    private static final int RESET_TTL_MINUTES = 30;

    private static final Set<String> TRIAL_MODULES = Set.of(
            "DASHBOARD", "MASTER_DATA", "PROCUREMENT", "INVENTORY",
            "MANUFACTURING", "SALES", "DISPATCH", "FINANCE", "QUALITY", "MAINTENANCE", "REPORTS", "CRM"
    );

    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider tokenProvider;
    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationConfigRepository orgConfigRepository;
    private final SubscriptionPlanRepository subscriptionPlanRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectProvider<PasswordResetMailer> passwordResetMailer;
    private final ObjectProvider<ResendEmailClient> resendEmailClient;
    private final Environment environment;

    @Value("${app.mail.expose-dev-token:false}")
    private boolean exposeDevResetToken;

    @Value("${app.signup.enabled:true}")
    private boolean signupEnabled;

    @Override
    @Transactional
    public AuthResponse login(LoginRequest request) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.email().trim().toLowerCase(), request.password())
        );

        CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
        User user = userRepository.findByEmailWithOrganization(userDetails.getEmail())
                .orElseThrow(() -> new ResourceNotFoundException("User not found with email: " + userDetails.getEmail()));

        if (user.isMfaEnabled()) {
            if (request.totpCode() == null || request.totpCode().isBlank()) {
                return new AuthResponse(
                        null, null, "Bearer", 0L, true,
                        toUserSummary(user, userDetails),
                        new OrganizationSummaryResponse(
                                user.getOrganization().getId(),
                                user.getOrganization().getName(),
                                user.getOrganization().getSlug()));
            }
            if (!TotpUtil.verifyCode(user.getMfaSecret(), request.totpCode())) {
                throw new BadCredentialsException("Invalid 2FA verification code.");
            }
        }

        return issueSession(user, userDetails, UUID.randomUUID().toString());
    }

    @Override
    @Transactional(noRollbackFor = BadCredentialsException.class)
    public AuthResponse refresh(RefreshTokenRequest request) {
        String hash = hashToken(request.refreshToken());
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token."));

        LocalDateTime now = LocalDateTime.now();
        if (existing.getRevokedAt() != null) {
            // Reuse of an already rotated/revoked token triggers family-wide revocation
            List<RefreshToken> family = refreshTokenRepository.findByFamilyIdAndRevokedAtIsNull(existing.getFamilyId());
            for (RefreshToken tok : family) {
                tok.setRevokedAt(now);
            }
            refreshTokenRepository.saveAll(family);
            log.warn("Detected refresh token reuse for family {} (user {})",
                    existing.getFamilyId(), existing.getUser().getEmail());
            throw new BadCredentialsException("Refresh token already used or revoked. Session family terminated.");
        }
        if (existing.getExpiresAt().isBefore(now)) {
            throw new BadCredentialsException("Refresh token has expired. Please log in again.");
        }

        User user = userRepository.findByEmailWithOrganization(existing.getUser().getEmail())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (!user.isActive() || !user.getOrganization().isActive()) {
            throw new BadCredentialsException("User or organization is inactive.");
        }

        String rawNext = UUID.randomUUID() + "-" + UUID.randomUUID();
        RefreshToken next = refreshTokenRepository.save(RefreshToken.builder()
                .user(user)
                .tokenHash(hashToken(rawNext))
                .familyId(existing.getFamilyId())
                .expiresAt(now.plusDays(REFRESH_TTL_DAYS))
                .build());

        existing.setRevokedAt(now);
        existing.setReplacedByTokenId(next.getId());
        refreshTokenRepository.save(existing);

        CustomUserDetails details = new CustomUserDetails(user);
        String jwt = tokenProvider.generateToken(details);
        Organization org = user.getOrganization();
        return new AuthResponse(
                jwt, rawNext, "Bearer", tokenProvider.getExpirationMs(), false,
                toUserSummary(user, details),
                new OrganizationSummaryResponse(org.getId(), org.getName(), org.getSlug()));
    }

    @Override
    @Transactional
    public void logout(RefreshTokenRequest request) {
        String hash = hashToken(request.refreshToken());
        refreshTokenRepository.findByTokenHash(hash).ifPresent(token -> {
            LocalDateTime now = LocalDateTime.now();
            List<RefreshToken> family = refreshTokenRepository.findByFamilyIdAndRevokedAtIsNull(token.getFamilyId());
            for (RefreshToken t : family) {
                t.setRevokedAt(now);
            }
            refreshTokenRepository.saveAll(family);
            User user = token.getUser();
            user.setTokensRevokedAt(java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
            userRepository.save(user);
        });
    }

    @Override
    @Transactional
    public ForgotPasswordResponse forgotPassword(ForgotPasswordRequest request) {
        String message = "If an account exists for that email, you will receive password reset instructions.";
        boolean devReset = exposeDevResetToken && !environment.matchesProfiles("prod");
        ResendEmailClient resend = resendEmailClient.getIfAvailable();
        boolean useResend = resend != null && resend.isConfigured();
        PasswordResetMailer mailer = passwordResetMailer.getIfAvailable();
        String email = request.email().trim().toLowerCase();
        var userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty() || (!devReset && !useResend && mailer == null)) {
            return new ForgotPasswordResponse(true, message, null);
        }
        String rawToken = UUID.randomUUID().toString();
        PasswordResetToken resetToken = passwordResetTokenRepository.save(PasswordResetToken.builder()
                .user(userOpt.get())
                .tokenHash(hashToken(rawToken))
                .expiresAt(LocalDateTime.now().plusMinutes(RESET_TTL_MINUTES))
                .build());
        if (devReset) {
            return new ForgotPasswordResponse(true, "Development reset token generated.", rawToken);
        }
        if (useResend) {
            try {
                resend.sendPasswordReset(email, rawToken, RESET_TTL_MINUTES);
            } catch (RuntimeException ex) {
                passwordResetTokenRepository.delete(resetToken);
                log.error("Password reset email via Resend failed: {}", ex.getMessage());
            }
            return new ForgotPasswordResponse(true, message, null);
        }
        try {
            mailer.send(email, rawToken, RESET_TTL_MINUTES);
        } catch (MessagingException ex) {
            passwordResetTokenRepository.delete(resetToken);
            log.error("Password reset email could not be delivered ({})", ex.getClass().getSimpleName());
        }
        return new ForgotPasswordResponse(true, message, null);
    }

    @Override
    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        String hash = hashToken(request.token().trim());
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new IllegalArgumentException("Invalid password reset token."));
        LocalDateTime now = LocalDateTime.now();
        if (resetToken.getUsedAt() != null) {
            throw new IllegalArgumentException("Password reset token has already been used.");
        }
        if (resetToken.getExpiresAt().isBefore(now)) {
            throw new IllegalArgumentException("Password reset token has expired.");
        }

        User user = resetToken.getUser();
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setTokensRevokedAt(java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
        userRepository.save(user);

        resetToken.setUsedAt(now);
        passwordResetTokenRepository.save(resetToken);
        List<RefreshToken> activeTokens = refreshTokenRepository.findByUserIdAndRevokedAtIsNull(user.getId());
        for (RefreshToken t : activeTokens) {
            t.setRevokedAt(now);
        }
        refreshTokenRepository.saveAll(activeTokens);
    }

    @Override
    @Transactional
    public AuthResponse signup(SignupRequest request) {
        if (!signupEnabled) {
            throw new org.springframework.security.access.AccessDeniedException("Workspace signup is disabled.");
        }
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("An account with email '" + email + "' already exists.");
        }
        String baseSlug = request.organizationName().trim().toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)", "");
        if (baseSlug.isBlank()) baseSlug = "workspace";
        String slug = baseSlug + "-" + UUID.randomUUID().toString().substring(0, 5);

        SubscriptionPlan trialPlan = subscriptionPlanRepository.findByCodeIgnoreCase("TRIAL").orElse(null);

        Organization org = organizationRepository.save(Organization.builder()
                .name(request.organizationName().trim())
                .slug(slug)
                .country(request.country() != null && !request.country().isBlank() ? request.country().trim() : "India")
                .baseCurrency(request.baseCurrency() != null && !request.baseCurrency().isBlank() ? request.baseCurrency().trim().toUpperCase() : "INR")
                .timeZone("Asia/Kolkata")
                .subscriptionPlan(trialPlan)
                .subscriptionStatus("TRIAL")
                .trialEndsAt(LocalDateTime.now().plusDays(14))
                .active(true)
                .build());

        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(TRIAL_MODULES)
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().build())
                .build());

        User admin = userRepository.save(User.builder()
                .organization(org)
                .email(email)
                .fullName(request.fullName().trim())
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(Role.ROLE_ORG_ADMIN)
                .active(true)
                .build());

        CustomUserDetails details = new CustomUserDetails(admin);
        return issueSession(admin, details, UUID.randomUUID().toString());
    }

    @Override
    @Transactional
    public MfaEnrollmentResponse enrollMfa(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
        if (user.isMfaEnabled()) {
            throw new IllegalStateException("Two-factor authentication is already enabled. Disable it before re-enrolling.");
        }
        String secret = TotpUtil.generateSecret();
        user.setMfaSecret(secret);
        userRepository.save(user);
        return new MfaEnrollmentResponse(
                secret,
                TotpUtil.buildOtpAuthUri("Mandren", user.getEmail(), secret),
                false);
    }

    @Override
    @Transactional
    public MfaEnrollmentResponse confirmMfa(Long userId, MfaConfirmRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
        if (user.isMfaEnabled()) {
            throw new IllegalStateException("Two-factor authentication is already enabled.");
        }
        String serverSecret = user.getMfaSecret();
        if (serverSecret == null || serverSecret.isBlank()) {
            throw new IllegalStateException("MFA enrollment has not been initiated.");
        }
        if (request.secret() != null && !request.secret().isBlank() && !serverSecret.equals(request.secret().trim())) {
            throw new IllegalArgumentException("MFA secret mismatch.");
        }
        if (!TotpUtil.verifyCode(serverSecret, request.totpCode())) {
            throw new IllegalArgumentException("Invalid 6-digit authenticator code.");
        }
        user.setMfaEnabled(true);
        userRepository.save(user);
        return new MfaEnrollmentResponse(
                serverSecret, TotpUtil.buildOtpAuthUri("Mandren", user.getEmail(), serverSecret), true);
    }

    @Override
    @Transactional
    public void disableMfa(Long userId, MfaDisableRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
        if (user.isMfaEnabled()) {
            boolean passwordOk = request != null && request.currentPassword() != null
                    && !request.currentPassword().isBlank()
                    && passwordEncoder.matches(request.currentPassword(), user.getPasswordHash());
            boolean totpOk = request != null && request.totpCode() != null
                    && !request.totpCode().isBlank()
                    && user.getMfaSecret() != null
                    && TotpUtil.verifyCode(user.getMfaSecret(), request.totpCode());
            if (!passwordOk && !totpOk) {
                throw new org.springframework.security.access.AccessDeniedException(
                        "Current password or valid authenticator code is required to disable 2FA.");
            }
        }
        user.setMfaEnabled(false);
        user.setMfaSecret(null);
        userRepository.save(user);
    }

    @Override
    @Transactional(readOnly = true)
    public UserSummaryResponse getCurrentUser(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
        return toUserSummary(user, new CustomUserDetails(user));
    }

    private AuthResponse issueSession(User user, CustomUserDetails userDetails, String familyId) {
        String jwt = tokenProvider.generateToken(userDetails);
        String rawRefresh = UUID.randomUUID() + "-" + UUID.randomUUID();
        refreshTokenRepository.save(RefreshToken.builder()
                .user(user)
                .tokenHash(hashToken(rawRefresh))
                .familyId(familyId)
                .expiresAt(LocalDateTime.now().plusDays(REFRESH_TTL_DAYS))
                .build());

        Organization org = user.getOrganization();
        return new AuthResponse(
                jwt, rawRefresh, "Bearer", tokenProvider.getExpirationMs(), false,
                toUserSummary(user, userDetails),
                new OrganizationSummaryResponse(org.getId(), org.getName(), org.getSlug()));
    }

    private UserSummaryResponse toUserSummary(User user, CustomUserDetails details) {
        return new UserSummaryResponse(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getRole(),
                user.getOrganization().getId(),
                details.getOrgRoleId(),
                details.getOrgRoleName(),
                details.getAllowedModules(),
                details.getPermissions(),
                user.isMfaEnabled());
    }

    private static String hashToken(String raw) {
        return ObjectStorageService.sha256Hex(raw.getBytes(StandardCharsets.UTF_8));
    }
}
