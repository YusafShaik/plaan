# syntax=docker/dockerfile:1

FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /app

COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN chmod +x ./gradlew

# Download dependencies with BuildKit cache mount
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew dependencies --no-daemon

COPY src ./src
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew bootJar --no-daemon -x test && \
    java -Djarmode=tools -jar build/libs/mandren-0.0.1-SNAPSHOT.jar extract --layers --launcher --destination extracted

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S mandren && adduser -S -G mandren mandren && \
    mkdir -p /var/lib/mandren/documents && \
    chown -R mandren:mandren /app /var/lib/mandren

# Copy Spring Boot layers from least-frequently to most-frequently changed
COPY --from=builder --chown=mandren:mandren /app/extracted/dependencies/ ./
COPY --from=builder --chown=mandren:mandren /app/extracted/spring-boot-loader/ ./
COPY --from=builder --chown=mandren:mandren /app/extracted/snapshot-dependencies/ ./
COPY --from=builder --chown=mandren:mandren /app/extracted/application/ ./

USER mandren

ENV SERVER_ADDRESS=0.0.0.0 \
    SPRING_PROFILES_ACTIVE=prod \
    STORAGE_LOCAL_DIR=/var/lib/mandren/documents \
    JAVA_TOOL_OPTIONS="-XX:+UseContainerSupport -XX:InitialRAMPercentage=25.0 -XX:MaxRAMPercentage=70.0 -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/urandom"

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health || exit 1

ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
