package com.mandren.service;

import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

@Component
@Profile("prod")
@ConditionalOnExpression("!'${app.mail.host:}'.isBlank()")
public class PasswordResetMailer {

    private final Session session;
    private final String host;
    private final int port;
    private final String username;
    private final String password;
    private final InternetAddress from;
    private final URI resetPage;

    public PasswordResetMailer(
            @Value("${app.mail.host}") String host,
            @Value("${app.mail.port}") int port,
            @Value("${app.mail.username}") String username,
            @Value("${app.mail.password}") String password,
            @Value("${app.mail.from}") String from,
            @Value("${app.public-origin}") URI publicOrigin) throws MessagingException {
        if (host.isBlank() || username.isBlank() || password.isBlank() || from.isBlank()) {
            throw new IllegalStateException("Production password reset requires SMTP configuration.");
        }
        if (!"https".equals(publicOrigin.getScheme()) || publicOrigin.getHost() == null
                || publicOrigin.getUserInfo() != null || publicOrigin.getQuery() != null
                || publicOrigin.getFragment() != null
                || !(publicOrigin.getPath().isEmpty() || publicOrigin.getPath().equals("/"))) {
            throw new IllegalStateException("PUBLIC_ORIGIN must be an HTTPS origin.");
        }

        this.host = host;
        this.port = port;
        this.username = username;
        this.password = password;
        this.from = new InternetAddress(from, true);
        this.resetPage = publicOrigin.resolve("/login");

        Properties properties = new Properties();
        properties.setProperty("mail.smtp.auth", "true");
        properties.setProperty("mail.smtp.starttls.required", "true");
        properties.setProperty("mail.smtp.ssl.checkserveridentity", "true");
        properties.setProperty("mail.smtp.connectiontimeout", "5000");
        properties.setProperty("mail.smtp.timeout", "5000");
        properties.setProperty("mail.smtp.writetimeout", "5000");
        this.session = Session.getInstance(properties);
    }

    public void send(String email, String token, int validMinutes) throws MessagingException {
        MimeMessage message = new MimeMessage(session);
        message.setFrom(from);
        message.setRecipient(Message.RecipientType.TO, new InternetAddress(email, true));
        message.setSubject("Reset your Mandren password", StandardCharsets.UTF_8.name());
        message.setText("Open this Mandren link to reset your password within %d minutes:\n\n%s#reset=%s\n\n"
                .formatted(validMinutes, resetPage, token) + "If you did not request a reset, you can ignore this email.",
                StandardCharsets.UTF_8.name());
        message.saveChanges();

        try (Transport transport = session.getTransport("smtp")) {
            transport.connect(host, port, username, password);
            transport.sendMessage(message, message.getAllRecipients());
        }
    }
}
