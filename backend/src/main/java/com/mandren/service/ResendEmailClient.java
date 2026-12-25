package com.mandren.service;

import tools.jackson.databind.ObjectMapper;
import com.mandren.entity.PortalType;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Slf4j
@Component
public class ResendEmailClient {

    private final String apiKey;
    private final String from;
    private final URI publicOrigin;
    private final URI resendEndpoint;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public ResendEmailClient(
            @Value("${app.mail.resend.api-key:}") String apiKey,
            @Value("${app.mail.from:}") String from,
            @Value("${app.public-origin:http://localhost:5173}") String publicOrigin,
            @Value("${app.mail.resend.base-url:https://api.resend.com}") String resendBaseUrl,
            ObjectMapper objectMapper) {
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.from = from != null ? from.trim() : "";
        this.publicOrigin = URI.create(publicOrigin != null && !publicOrigin.isBlank()
                ? publicOrigin.trim()
                : "http://localhost:5173");
        String base = resendBaseUrl != null && !resendBaseUrl.isBlank()
                ? resendBaseUrl.trim().replaceAll("/+$", "")
                : "https://api.resend.com";
        this.resendEndpoint = URI.create(base + "/emails");
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public boolean isConfigured() {
        return !apiKey.isBlank() && !from.isBlank();
    }

    public void sendPasswordReset(String toEmail, String rawToken, int validMinutes) {
        String actionUrl = publicOrigin.resolve("/login").toString() + "#reset=" + rawToken;
        String text = """
                Mandren — Password Reset

                Open this link to reset your password within %d minutes:
                %s

                If you did not request a reset, you can safely ignore this email.
                """.formatted(validMinutes, actionUrl);
        String html = buildBrandedHtml(
                "Reset your password",
                "We received a request to reset the password for your Mandren account.",
                "This link expires in " + validMinutes + " minutes. If you did not request a reset, you can safely ignore this email.",
                "Reset password",
                actionUrl
        );
        sendEmail(toEmail, "Reset your Mandren password", text, html);
    }

    public void sendWorkspaceInvite(String toEmail, String fullName, String orgName, String rawToken, int validHours) {
        String actionUrl = publicOrigin.resolve("/login").toString() + "#reset=" + rawToken;
        String greeting = fullName != null && !fullName.isBlank() ? "Hi " + fullName.trim() + "," : "Hello,";
        String text = """
                Mandren — Workspace Invitation

                %s

                Your Mandren workspace "%s" is ready.
                Open this link within %d hours to set your password and sign in:
                %s
                """.formatted(greeting, orgName, validHours, actionUrl);
        String html = buildBrandedHtml(
                "You're invited to " + orgName,
                greeting + " Your Mandren workspace \"" + orgName + "\" has been provisioned and is ready for you.",
                "Use the button below within " + validHours + " hours to set your password and sign in to your workspace.",
                "Accept invitation & set password",
                actionUrl
        );
        sendEmail(toEmail, "You're invited to Mandren — " + orgName, text, html);
    }

    public void sendPortalInvite(
            String toEmail, String partyName, PortalType portalType, String rawToken, LocalDateTime expiresAt) {
        String path = portalType == PortalType.VENDOR ? "/portal/vendor" : "/portal/customer";
        String actionUrl = publicOrigin.resolve(path + "?token=" + rawToken).toString();
        String roleLabel = portalType == PortalType.VENDOR ? "Vendor Portal" : "Customer Portal";
        String text = """
                Mandren — %s

                Hello %s,

                You have been invited to the Mandren %s.
                Open your portal link below (valid until %s):
                %s
                """.formatted(roleLabel, partyName, roleLabel, expiresAt, actionUrl);
        String html = buildBrandedHtml(
                "Access your " + roleLabel,
                "Hello " + partyName + ", you have been granted access to the Mandren " + roleLabel + ".",
                "This secure link is valid until " + expiresAt + ". No separate password is required.",
                "Open " + roleLabel,
                actionUrl
        );
        sendEmail(toEmail, "Your Mandren " + roleLabel + " access link", text, html);
    }

    public void sendEmail(String toEmail, String subject, String textBody, String htmlBody) {
        if (!isConfigured()) {
            throw new IllegalStateException("Resend email is not configured (set RESEND_API_KEY and MAIL_FROM).");
        }
        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "from", from,
                    "to", List.of(toEmail),
                    "subject", subject,
                    "text", textBody,
                    "html", htmlBody
            ));
            HttpRequest request = HttpRequest.newBuilder(resendEndpoint)
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("Resend API returned status {} for recipient domain", response.statusCode());
                throw new IllegalStateException("Resend email delivery failed with status " + response.statusCode());
            }
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            throw new IllegalStateException("Failed to send email via Resend: " + ex.getMessage(), ex);
        }
    }

    private String buildBrandedHtml(
            String heading, String intro, String note, String ctaLabel, String ctaUrl) {
        String logoUrl = escapeHtml(publicOrigin.resolve("/brand/mark-black.svg").toString());
        String safeHeading = escapeHtml(heading);
        String safeIntro = escapeHtml(intro);
        String safeNote = escapeHtml(note);
        String safeCtaLabel = escapeHtml(ctaLabel);
        String safeCtaUrl = escapeHtml(ctaUrl);
        return """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                  <title>%s</title>
                </head>
                <body style="margin:0;padding:0;background-color:#fbfcfd;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background-color:#fbfcfd;padding:40px 16px;">
                    <tr>
                      <td align="center">
                        <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
                          <tr>
                            <td style="padding:28px 32px 20px 32px;border-bottom:1px solid #f1f5f9;">
                              <table role="presentation" cellspacing="0" cellpadding="0">
                                <tr>
                                  <td style="vertical-align:middle;padding-right:10px;">
                                    <img src="%s" alt="Mandren" width="28" height="20" style="display:block;border:0;height:20px;width:auto;" />
                                  </td>
                                  <td style="vertical-align:middle;font-size:20px;font-weight:600;letter-spacing:-0.02em;color:#111827;">
                                    Mandren
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding:28px 32px 32px 32px;">
                              <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;font-weight:600;color:#111827;">%s</h1>
                              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#4b5563;">%s</p>
                              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                                <tr>
                                  <td align="center" style="background-color:#5266eb;border-radius:9999px;">
                                    <a href="%s" target="_blank" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:9999px;">%s</a>
                                  </td>
                                </tr>
                              </table>
                              <p style="margin:0 0 16px 0;font-size:13px;line-height:1.5;color:#6b7280;">%s</p>
                              <p style="margin:0;padding-top:16px;border-top:1px solid #f1f5f9;font-size:12px;line-height:1.5;color:#9ca3af;word-break:break-all;">
                                If the button doesn't work, copy and paste this link into your browser:<br />
                                <a href="%s" style="color:#5266eb;text-decoration:underline;">%s</a>
                              </p>
                            </td>
                          </tr>
                        </table>
                        <p style="margin:20px 0 0 0;font-size:12px;color:#9ca3af;">
                          Mandren Manufacturing &amp; Operations Workspace
                        </p>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """.formatted(
                safeHeading,
                logoUrl,
                safeHeading,
                safeIntro,
                safeCtaUrl,
                safeCtaLabel,
                safeNote,
                safeCtaUrl,
                safeCtaUrl
        );
    }

    private static String escapeHtml(String value) {
        if (value == null) return "";
        return value
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
