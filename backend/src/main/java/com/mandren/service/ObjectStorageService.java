package com.mandren.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;

/**
 * S3-compatible object storage adapter supporting AWS S3, Cloudflare R2, MinIO,
 * and local filesystem dev/test storage with time-limited pre-signed URLs.
 */
@Service
public class ObjectStorageService {

    private static final DateTimeFormatter AMZ_DATE_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DATE_STAMP_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC);

    @Value("${app.storage.mode:local}")
    private String mode;

    @Value("${app.storage.provider:LOCAL}")
    private String configuredProvider;

    @Value("${app.storage.local-dir:${java.io.tmpdir}/plaan-storage}")
    private String localDir;

    @Value("${app.storage.endpoint:}")
    private String endpoint;

    @Value("${app.storage.region:us-east-1}")
    private String region;

    @Value("${app.storage.bucket:plaan-documents}")
    private String bucket;

    @Value("${app.storage.access-key:}")
    private String accessKey;

    @Value("${app.storage.secret-key:}")
    private String secretKey;

    @Value("${app.storage.path-style:true}")
    private boolean pathStyle;

    @Value("${app.jwt.secret:plaan-local-storage-signing-secret}")
    private String localSigningSecret;

    @Value("${app.storage.presign-expiry-minutes:15}")
    private int presignExpiryMinutes;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    public boolean isS3Mode() {
        return "s3".equalsIgnoreCase(mode);
    }

    public String providerName() {
        if (!isS3Mode()) {
            return "LOCAL";
        }
        return configuredProvider != null && !configuredProvider.isBlank()
                ? configuredProvider.trim().toUpperCase()
                : "S3";
    }

    public int defaultExpirySeconds() {
        return Math.max(60, presignExpiryMinutes * 60);
    }

    public void putObject(String storageKey, byte[] bytes, String contentType) {
        if (bytes == null) {
            throw new IllegalArgumentException("File content cannot be null");
        }
        if (isS3Mode()) {
            putObjectS3(storageKey, bytes, contentType);
            return;
        }
        Path target = resolveLocalPath(storageKey);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to write object to local storage: " + storageKey, ex);
        }
    }

    public byte[] getObject(String storageKey) {
        if (isS3Mode()) {
            return getObjectS3(storageKey);
        }
        Path target = resolveLocalPath(storageKey);
        if (!Files.exists(target)) {
            throw new IllegalStateException("Stored object missing: " + storageKey);
        }
        try {
            return Files.readAllBytes(target);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read object from local storage: " + storageKey, ex);
        }
    }

    public boolean exists(String storageKey) {
        if (isS3Mode()) {
            try {
                HttpRequest req = signedS3Request("HEAD", storageKey, null, null);
                HttpResponse<Void> resp = httpClient.send(req, HttpResponse.BodyHandlers.discarding());
                return resp.statusCode() >= 200 && resp.statusCode() < 300;
            } catch (Exception e) {
                return false;
            }
        }
        return Files.exists(resolveLocalPath(storageKey));
    }

    public void deleteObject(String storageKey) {
        if (isS3Mode()) {
            try {
                HttpRequest req = signedS3Request("DELETE", storageKey, null, null);
                httpClient.send(req, HttpResponse.BodyHandlers.discarding());
            } catch (Exception e) {
                throw new IllegalStateException("Failed to delete object from S3 storage", e);
            }
            return;
        }
        try {
            Files.deleteIfExists(resolveLocalPath(storageKey));
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to delete local object: " + storageKey, ex);
        }
    }

    public record PresignedResult(String url, String method, Instant expiresAt) {}

    public PresignedResult presignUpload(String storageKey, String contentType, int expirySeconds) {
        int expSec = Math.max(60, Math.min(expirySeconds, 3600));
        Instant expiresAt = Instant.now().plusSeconds(expSec);
        if (isS3Mode()) {
            String url = buildS3PresignedUrl("PUT", storageKey, expSec, null);
            return new PresignedResult(url, "PUT", expiresAt);
        }
        long expEpoch = expiresAt.getEpochSecond();
        String sig = signLocalToken("UPLOAD", storageKey, expEpoch);
        String encodedKey = urlEncode(storageKey);
        String encodedType = urlEncode(contentType != null ? contentType : "application/octet-stream");
        String url = "/api/v1/documents/presigned-upload?key=" + encodedKey
                + "&contentType=" + encodedType
                + "&exp=" + expEpoch
                + "&sig=" + sig;
        return new PresignedResult(url, "PUT", expiresAt);
    }

    public PresignedResult presignDownload(
            Long docId, Long orgId, String storageKey, String fileName, boolean inline, int expirySeconds) {
        int expSec = Math.max(60, Math.min(expirySeconds, 3600));
        Instant expiresAt = Instant.now().plusSeconds(expSec);
        if (isS3Mode()) {
            String disp = (inline ? "inline" : "attachment") + "; filename=\"" + sanitizeHeaderName(fileName) + "\"";
            String url = buildS3PresignedUrl("GET", storageKey, expSec, Map.of("response-content-disposition", disp));
            return new PresignedResult(url, "GET", expiresAt);
        }
        long expEpoch = expiresAt.getEpochSecond();
        String payload = orgId + ":" + docId + ":" + inline;
        String sig = signLocalToken("DOWNLOAD", payload, expEpoch);
        String url = "/api/v1/documents/presigned/" + docId
                + "?orgId=" + orgId
                + "&inline=" + inline
                + "&exp=" + expEpoch
                + "&sig=" + sig;
        return new PresignedResult(url, "GET", expiresAt);
    }

    public boolean verifyDownloadToken(Long docId, Long orgId, boolean inline, long expEpoch, String sig) {
        if (sig == null || sig.isBlank() || Instant.now().getEpochSecond() > expEpoch) {
            return false;
        }
        String expected = signLocalToken("DOWNLOAD", orgId + ":" + docId + ":" + inline, expEpoch);
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8));
    }

    public boolean verifyUploadToken(String storageKey, long expEpoch, String sig) {
        if (sig == null || sig.isBlank() || Instant.now().getEpochSecond() > expEpoch) {
            return false;
        }
        String expected = signLocalToken("UPLOAD", storageKey, expEpoch);
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8));
    }

    private Path resolveLocalPath(String storageKey) {
        if (storageKey == null || storageKey.isBlank() || storageKey.contains("..")) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        Path base = Path.of(localDir).toAbsolutePath().normalize();
        Path resolved = base.resolve(storageKey).normalize();
        if (!resolved.startsWith(base)) {
            throw new IllegalArgumentException("Storage key escapes storage directory");
        }
        return resolved;
    }

    private String signLocalToken(String op, String target, long expEpoch) {
        String key = (localSigningSecret != null && !localSigningSecret.isBlank())
                ? localSigningSecret
                : "plaan-local-storage-signing-secret";
        byte[] mac = hmacSha256(key.getBytes(StandardCharsets.UTF_8), op + "|" + target + "|" + expEpoch);
        return HexFormat.of().formatHex(mac);
    }

    // --- Pure-JDK AWS SigV4 Implementation (AWS S3 / Cloudflare R2 / MinIO) ---

    private void putObjectS3(String storageKey, byte[] bytes, String contentType) {
        try {
            HttpRequest req = signedS3Request("PUT", storageKey, bytes, contentType);
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("S3 PUT failed (" + resp.statusCode() + "): " + resp.body());
            }
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("S3 PUT failed for " + storageKey, ex);
        }
    }

    private byte[] getObjectS3(String storageKey) {
        try {
            HttpRequest req = signedS3Request("GET", storageKey, null, null);
            HttpResponse<byte[]> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("S3 GET failed (" + resp.statusCode() + ")");
            }
            return resp.body();
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("S3 GET failed for " + storageKey, ex);
        }
    }

    private URI resolveS3BaseUri() {
        String raw = (endpoint != null && !endpoint.isBlank())
                ? endpoint.trim().replaceAll("/+$", "")
                : "https://s3." + region + ".amazonaws.com";
        return URI.create(raw);
    }

    private String s3ObjectPath(String storageKey) {
        String cleanKey = storageKey.startsWith("/") ? storageKey.substring(1) : storageKey;
        if (pathStyle) {
            return "/" + bucket + "/" + encodePathPreservingSlashes(cleanKey);
        }
        return "/" + encodePathPreservingSlashes(cleanKey);
    }

    private String s3Host(URI baseUri) {
        int port = baseUri.getPort();
        String host = pathStyle ? baseUri.getHost() : (bucket + "." + baseUri.getHost());
        return port > 0 ? host + ":" + port : host;
    }

    private HttpRequest signedS3Request(String method, String storageKey, byte[] body, String contentType) {
        requireS3Credentials();
        URI base = resolveS3BaseUri();
        String host = s3Host(base);
        String canonicalUri = s3ObjectPath(storageKey);
        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);
        String payloadHash = sha256Hex(body != null ? body : new byte[0]);

        String canonicalHeaders = "host:" + host + "\nx-amz-content-sha256:" + payloadHash + "\nx-amz-date:" + amzDate + "\n";
        String signedHeaders = "host;x-amz-content-sha256;x-amz-date";
        String canonicalRequest = method + "\n" + canonicalUri + "\n\n" + canonicalHeaders + "\n" + signedHeaders + "\n" + payloadHash;
        String scope = dateStamp + "/" + region + "/s3/aws4_request";
        String stringToSign = "AWS4-HMAC-SHA256\n" + amzDate + "\n" + scope + "\n" + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey(dateStamp), stringToSign));

        String authorization = "AWS4-HMAC-SHA256 Credential=" + accessKey + "/" + scope
                + ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;

        URI fullUri = URI.create(base.getScheme() + "://" + host + canonicalUri);
        HttpRequest.Builder builder = HttpRequest.newBuilder(fullUri)
                .timeout(Duration.ofSeconds(30))
                .header("x-amz-date", amzDate)
                .header("x-amz-content-sha256", payloadHash)
                .header("Authorization", authorization);
        if (contentType != null && !contentType.isBlank()) {
            builder.header("Content-Type", contentType);
        }
        return switch (method) {
            case "PUT" -> builder.PUT(HttpRequest.BodyPublishers.ofByteArray(body)).build();
            case "DELETE" -> builder.DELETE().build();
            case "HEAD" -> builder.method("HEAD", HttpRequest.BodyPublishers.noBody()).build();
            default -> builder.GET().build();
        };
    }

    private String buildS3PresignedUrl(String method, String storageKey, int expirySeconds, Map<String, String> extraQuery) {
        requireS3Credentials();
        URI base = resolveS3BaseUri();
        String host = s3Host(base);
        String canonicalUri = s3ObjectPath(storageKey);
        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);
        String scope = dateStamp + "/" + region + "/s3/aws4_request";

        TreeMap<String, String> queryParams = new TreeMap<>();
        queryParams.put("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
        queryParams.put("X-Amz-Credential", accessKey + "/" + scope);
        queryParams.put("X-Amz-Date", amzDate);
        queryParams.put("X-Amz-Expires", String.valueOf(expirySeconds));
        queryParams.put("X-Amz-SignedHeaders", "host");
        if (extraQuery != null) {
            queryParams.putAll(extraQuery);
        }

        StringBuilder canonicalQuery = new StringBuilder();
        queryParams.forEach((k, v) -> {
            if (!canonicalQuery.isEmpty()) canonicalQuery.append('&');
            canonicalQuery.append(urlEncode(k)).append('=').append(urlEncode(v));
        });

        String canonicalRequest = method + "\n" + canonicalUri + "\n" + canonicalQuery + "\nhost:" + host + "\n\nhost\nUNSIGNED-PAYLOAD";
        String stringToSign = "AWS4-HMAC-SHA256\n" + amzDate + "\n" + scope + "\n" + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey(dateStamp), stringToSign));

        return base.getScheme() + "://" + host + canonicalUri + "?" + canonicalQuery + "&X-Amz-Signature=" + signature;
    }

    private void requireS3Credentials() {
        if (accessKey == null || accessKey.isBlank() || secretKey == null || secretKey.isBlank()) {
            throw new IllegalStateException("S3 mode requires app.storage.access-key and app.storage.secret-key");
        }
    }

    private byte[] signingKey(String dateStamp) {
        byte[] kDate = hmacSha256(("AWS4" + secretKey).getBytes(StandardCharsets.UTF_8), dateStamp);
        byte[] kRegion = hmacSha256(kDate, region);
        byte[] kService = hmacSha256(kRegion, "s3");
        return hmacSha256(kService, "aws4_request");
    }

    private static byte[] hmacSha256(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException("HMAC-SHA256 signing failed", e);
        }
    }

    public static String sha256Hex(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 hashing failed", e);
        }
    }

    private static String encodePathPreservingSlashes(String path) {
        String[] parts = path.split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) sb.append('/');
            sb.append(urlEncode(parts[i]));
        }
        return sb.toString();
    }

    private static String urlEncode(String val) {
        return URLEncoder.encode(val, StandardCharsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~");
    }

    private static String sanitizeHeaderName(String name) {
        return name == null ? "document" : name.replaceAll("[\"\r\n/\\\\]", "_");
    }
}
