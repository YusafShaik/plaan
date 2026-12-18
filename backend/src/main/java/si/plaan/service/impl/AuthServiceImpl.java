package si.plaan.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import si.plaan.dto.request.*;
import si.plaan.dto.response.*;
import si.plaan.entity.*;
import si.plaan.exception.ResourceNotFoundException;
import si.plaan.repository.*;
import si.plaan.security.CustomUserDetails;
import si.plaan.security.JwtTokenProvider;
import si.plaan.service.AuthService;
import si.plaan.service.ObjectStorageService;
import si.plaan.util.TotpUtil;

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

    @Value("${app.mail.expose-dev-token:true}")
    private boolean exposeDevResetToken;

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
    @Transactional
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
        });
    }

    @Override
    @Transactional
    public ForgotPasswordResponse forgotPassword(ForgotPasswordRequest request) {
        String email = request.email().trim().toLowerCase();
        var userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            return new ForgotPasswordResponse(
                    true, "If an account exists for that email, a reset link has been dispatched.", null);
        }
        User user = userOpt.get();
        String rawToken = UUID.randomUUID().toString();
        passwordResetTokenRepository.save(PasswordResetToken.builder()
                .user(user)
                .tokenHash(hashToken(rawToken))
                .expiresAt(LocalDateTime.now().plusMinutes(RESET_TTL_MINUTES))
                .build());
        log.info("Generated single-use password reset token for {} (expires in {} min)", email, RESET_TTL_MINUTES);
        return new ForgotPasswordResponse(
                true,
                "Password reset link generated. Check your inbox (valid for 30 minutes).",
                exposeDevResetToken ? rawToken : null);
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
        String secret = TotpUtil.generateSecret();
        user.setMfaSecret(secret);
        userRepository.save(user);
        return new MfaEnrollmentResponse(
                secret,
                TotpUtil.buildOtpAuthUri("Plaan", user.getEmail(), secret),
                user.isMfaEnabled());
    }

    @Override
    @Transactional
    public MfaEnrollmentResponse confirmMfa(Long userId, MfaConfirmRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
        String secret = request.secret().trim();
        if (!TotpUtil.verifyCode(secret, request.totpCode())) {
            throw new IllegalArgumentException("Invalid 6-digit authenticator code.");
        }
        user.setMfaSecret(secret);
        user.setMfaEnabled(true);
        userRepository.save(user);
        return new MfaEnrollmentResponse(
                secret, TotpUtil.buildOtpAuthUri("Plaan", user.getEmail(), secret), true);
    }

    @Override
    @Transactional
    public void disableMfa(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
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
