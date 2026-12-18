package si.plaan.dto.response;

public record MfaEnrollmentResponse(
        String secret,
        String otpauthUri,
        boolean mfaEnabled
) {}
