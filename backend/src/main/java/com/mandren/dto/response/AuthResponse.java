package com.mandren.dto.response;

public record AuthResponse(
    String accessToken,
    String refreshToken,
    String tokenType,
    long expiresIn,
    boolean mfaRequired,
    UserSummaryResponse user,
    OrganizationSummaryResponse organization
) {
    public AuthResponse(
            String accessToken, String tokenType, long expiresIn,
            UserSummaryResponse user, OrganizationSummaryResponse organization) {
        this(accessToken, null, tokenType, expiresIn, false, user, organization);
    }
}
