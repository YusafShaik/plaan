package com.mandren;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.PasswordResetToken;
import com.mandren.repository.PasswordResetTokenRepository;
import com.mandren.service.*;
import com.mandren.util.TotpUtil;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class AuthLifecycleAndQuotaTests {

    @Autowired private AuthService authService;
    @Autowired private OrgTeamService orgTeamService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private SubscriptionService subscriptionService;
    @Autowired private PasswordResetTokenRepository resetTokenRepository;

    @Test
    void refreshRotationAndReuseDetectionAndServerSideLogout() {
        String email = "owner-" + UUID.randomUUID().toString().substring(0, 6) + "@plaan.test";
        AuthResponse signup = authService.signup(new SignupRequest(
                "Precision Works", "Aarav Owner", email, "Secret123!", "India", "INR"));
        assertNotNull(signup.accessToken());
        assertNotNull(signup.refreshToken());

        // Rotate refresh token once
        AuthResponse rotated = authService.refresh(new RefreshTokenRequest(signup.refreshToken()));
        assertNotNull(rotated.accessToken());
        assertNotEquals(signup.refreshToken(), rotated.refreshToken());

        // Reusing old token is rejected and revokes entire token family
        assertThrows(BadCredentialsException.class, () ->
                authService.refresh(new RefreshTokenRequest(signup.refreshToken())));
        assertThrows(BadCredentialsException.class, () ->
                authService.refresh(new RefreshTokenRequest(rotated.refreshToken())));

        // Fresh login -> logout revokes session server-side
        AuthResponse loggedIn = authService.login(new LoginRequest(email, "Secret123!"));
        authService.logout(new RefreshTokenRequest(loggedIn.refreshToken()));
        assertThrows(BadCredentialsException.class, () ->
                authService.refresh(new RefreshTokenRequest(loggedIn.refreshToken())));
    }

    @Test
    void forgotAndResetPasswordSingleUseAndExpiryAndTotpMfa() {
        String email = "mfa-" + UUID.randomUUID().toString().substring(0, 6) + "@plaan.test";
        AuthResponse signup = authService.signup(new SignupRequest(
                "Kinetix Forgings", "Meera QA", email, "OldPass123!", "India", "INR"));
        Long userId = signup.user().id();

        ForgotPasswordResponse forgot = authService.forgotPassword(new ForgotPasswordRequest(email));
        assertTrue(forgot.accepted());
        assertNotNull(forgot.devResetToken());

        // Single-use reset updates password
        authService.resetPassword(new ResetPasswordRequest(forgot.devResetToken(), "NewPass456!"));
        assertThrows(IllegalArgumentException.class, () ->
                authService.resetPassword(new ResetPasswordRequest(forgot.devResetToken(), "Another789!")));
        assertThrows(BadCredentialsException.class, () ->
                authService.login(new LoginRequest(email, "OldPass123!")));

        // Expired token is rejected
        ForgotPasswordResponse forgot2 = authService.forgotPassword(new ForgotPasswordRequest(email));
        String hash2 = ObjectStorageService.sha256Hex(forgot2.devResetToken().getBytes(StandardCharsets.UTF_8));
        PasswordResetToken tok = resetTokenRepository.findByTokenHash(hash2).orElseThrow();
        tok.setExpiresAt(LocalDateTime.now().minusMinutes(5));
        resetTokenRepository.save(tok);
        assertThrows(IllegalArgumentException.class, () ->
                authService.resetPassword(new ResetPasswordRequest(forgot2.devResetToken(), "ResetExpired1!")));

        // TOTP MFA enrollment & login challenge
        MfaEnrollmentResponse mfa = authService.enrollMfa(userId);
        String code = TotpUtil.codeForEpochSeconds(mfa.secret(), Instant.now().getEpochSecond());
        assertTrue(authService.confirmMfa(userId, new MfaConfirmRequest(mfa.secret(), code)).mfaEnabled());

        AuthResponse challenge = authService.login(new LoginRequest(email, "NewPass456!"));
        assertTrue(challenge.mfaRequired());
        assertNull(challenge.accessToken());

        String validCode = TotpUtil.codeForEpochSeconds(mfa.secret(), Instant.now().getEpochSecond());
        AuthResponse verified = authService.login(new LoginRequest(email, "NewPass456!", validCode));
        assertFalse(verified.mfaRequired());
        assertNotNull(verified.accessToken());
    }

    @Test
    void trialSignupEnforcesUserSeatAndWarehouseQuotasUntilUpgraded() {
        String email = "quota-" + UUID.randomUUID().toString().substring(0, 6) + "@plaan.test";
        AuthResponse signup = authService.signup(new SignupRequest(
                "Atlas Gears", "Rohan Admin", email, "TrialPass123!", "India", "INR"));
        Long orgId = signup.organization().id();

        OrgSubscriptionResponse sub = subscriptionService.getSubscription(orgId);
        assertEquals("TRIAL", sub.planCode());
        assertEquals(5, sub.maxUsers());
        assertEquals(2, sub.maxWarehouses());

        // 1 user already created by signup -> add 4 more to reach TRIAL seat cap of 5
        for (int i = 1; i <= 4; i++) {
            orgTeamService.createUser(orgId, new SaveOrgUserRequest(
                    "Operator " + i, "op" + i + "-" + orgId + "@plaan.test", "Pass1234!",
                    null, null, true));
        }
        assertThrows(IllegalStateException.class, () ->
                orgTeamService.createUser(orgId, new SaveOrgUserRequest(
                        "Overflow User", "overflow-" + orgId + "@plaan.test", "Pass1234!",
                        null, null, true)));

        // Warehouse quota = 2 on TRIAL
        warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(null, "Main Plant", "BLR", null, true));
        warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(null, "FG Dispatch", "BLR", null, true));
        assertThrows(IllegalStateException.class, () ->
                warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(null, "Third Store", "BLR", null, true)));

        // Upgrading to STARTER unlocks seats (10) and warehouses (3)
        OrgSubscriptionResponse upgraded = subscriptionService.changePlan(orgId, "STARTER");
        assertEquals("STARTER", upgraded.planCode());
        assertNotNull(orgTeamService.createUser(orgId, new SaveOrgUserRequest(
                "6th User", "u6-" + orgId + "@plaan.test", "Pass1234!", null, null, true)).id());
        assertNotNull(warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(
                null, "Third Store", "BLR", null, true)).id());
    }
}
