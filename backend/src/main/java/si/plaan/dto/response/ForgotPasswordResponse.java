package si.plaan.dto.response;

public record ForgotPasswordResponse(
        boolean accepted,
        String message,
        String devResetToken
) {}
