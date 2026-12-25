package com.mandren.service;

import com.mandren.dto.request.*;
import com.mandren.dto.response.*;

public interface AuthService {
    AuthResponse login(LoginRequest request);
    AuthResponse refresh(RefreshTokenRequest request);
    void logout(RefreshTokenRequest request);
    ForgotPasswordResponse forgotPassword(ForgotPasswordRequest request);
    void resetPassword(ResetPasswordRequest request);
    AuthResponse signup(SignupRequest request);
    MfaEnrollmentResponse enrollMfa(Long userId);
    MfaEnrollmentResponse confirmMfa(Long userId, MfaConfirmRequest request);
    void disableMfa(Long userId, MfaDisableRequest request);
    UserSummaryResponse getCurrentUser(Long userId);
}
