package com.mandren;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import com.mandren.dto.request.LoginRequest;
import com.mandren.dto.response.AuthResponse;
import com.mandren.service.AuthService;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class FlywayMigrationAndHealthTests {

    private static final String CLEAN_SCHEMA = "plaan_flyway_clean_test";

    @LocalServerPort
    private int port;

    @Autowired
    private Flyway flyway;

    @Autowired
    private AuthService authService;

    @DynamicPropertySource
    static void registerCleanSchemaProperties(DynamicPropertyRegistry registry) throws Exception {
        try (Connection conn = DriverManager.getConnection("jdbc:postgresql://localhost:5432/plaan", "postgres", "postgres");
             Statement stmt = conn.createStatement()) {
            stmt.execute("DROP SCHEMA IF EXISTS " + CLEAN_SCHEMA + " CASCADE");
            stmt.execute("CREATE SCHEMA " + CLEAN_SCHEMA);
        }

        registry.add("spring.datasource.url", () -> "jdbc:postgresql://localhost:5432/plaan?currentSchema=" + CLEAN_SCHEMA);
        registry.add("spring.datasource.hikari.schema", () -> CLEAN_SCHEMA);
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.schemas", () -> CLEAN_SCHEMA);
        registry.add("spring.flyway.default-schema", () -> CLEAN_SCHEMA);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> CLEAN_SCHEMA);
    }

    @AfterAll
    static void cleanupCleanSchema() throws Exception {
        try (Connection conn = DriverManager.getConnection("jdbc:postgresql://localhost:5432/plaan", "postgres", "postgres");
             Statement stmt = conn.createStatement()) {
            stmt.execute("DROP SCHEMA IF EXISTS " + CLEAN_SCHEMA + " CASCADE");
        }
    }

    @Test
    void cleanDatabaseAppliesBaselineMigrationAndPassesHibernateValidation() {
        MigrationInfo[] applied = flyway.info().applied();
        assertTrue(applied.length >= 1, "Expected V1__init.sql to apply on empty schema");
        assertEquals("1", applied[0].getVersion().getVersion());
        assertEquals("SUCCESS", applied[0].getState().name());
    }

    @Test
    void actuatorHealthAndMetricsEndpointsRespond() throws Exception {
        HttpClient client = HttpClient.newHttpClient();

        HttpResponse<String> health = client.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/actuator/health")).GET().build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertEquals(200, health.statusCode(), "Health body: " + health.body());
        assertTrue(health.body().contains("\"status\":\"UP\""), health.body());
        assertTrue(health.body().contains("\"db\":{\"status\":\"UP\"}"), health.body());

        HttpResponse<String> readiness = client.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/actuator/health/readiness")).GET().build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertEquals(200, readiness.statusCode(), "Readiness body: " + readiness.body());

        HttpResponse<String> unauthMetrics = client.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/actuator/metrics")).GET().build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertEquals(401, unauthMetrics.statusCode());

        AuthResponse auth = authService.login(new LoginRequest("platform@mandren.com", "admin123"));
        assertNotNull(auth.accessToken());

        HttpResponse<String> metrics = client.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/actuator/metrics"))
                        .header("Authorization", "Bearer " + auth.accessToken())
                        .GET()
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertEquals(200, metrics.statusCode(), "Metrics body: " + metrics.body());
        assertTrue(metrics.body().contains("\"names\""), metrics.body());
    }
}
