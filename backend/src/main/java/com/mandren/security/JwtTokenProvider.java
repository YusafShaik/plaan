package com.mandren.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Date;
import java.util.Set;

@Slf4j
@Component
public class JwtTokenProvider {

    private final SecretKey key;
    private final long expirationMs;

    private static final String DEFAULT_DEV_SECRET = "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";
    private static final Set<String> LOCAL_PROFILES = Set.of("dev", "local", "test");

    public JwtTokenProvider(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.expiration-ms}") long expirationMs,
            @Value("${spring.profiles.active:default}") String activeProfile) {
        boolean local = isLocalProfile(activeProfile);
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("FATAL: JWT_SECRET is not configured. Set app.jwt.secret / JWT_SECRET.");
        }
        if (DEFAULT_DEV_SECRET.equals(secret) && !local) {
            throw new IllegalStateException(
                    "FATAL: Default JWT secret cannot be used outside local/dev/test. Set JWT_SECRET.");
        }
        this.key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret));
        this.expirationMs = expirationMs;
    }

    private static boolean isLocalProfile(String activeProfile) {
        if (activeProfile == null || activeProfile.isBlank()) {
            return false;
        }
        for (String part : activeProfile.split(",")) {
            if (!LOCAL_PROFILES.contains(part.trim().toLowerCase())) {
                return false;
            }
        }
        return true;
    }

    public String generateToken(CustomUserDetails userDetails) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + expirationMs);

        return Jwts.builder()
                .subject(userDetails.getUsername())
                .claim("userId", userDetails.getId())
                .claim("organizationId", userDetails.getOrganizationId())
                .claim("role", userDetails.getRole().name())
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(key)
                .compact();
    }

    public String getEmailFromToken(String token) {
        return getClaims(token).getSubject();
    }

    public Long getUserIdFromToken(String token) {
        return getClaims(token).get("userId", Long.class);
    }

    public Long getOrganizationIdFromToken(String token) {
        return getClaims(token).get("organizationId", Long.class);
    }

    public String getRoleFromToken(String token) {
        return getClaims(token).get("role", String.class);
    }

    public Date getIssuedAtFromToken(String token) {
        return getClaims(token).getIssuedAt();
    }

    public boolean validateToken(String token) {
        try {
            Jwts.parser().verifyWith(key).build().parseSignedClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException ex) {
            log.error("Invalid JWT token: {}", ex.getMessage());
            return false;
        }
    }

    public long getExpirationMs() {
        return expirationMs;
    }

    private Claims getClaims(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
