# syntax=docker/dockerfile:1
# =============================================================================
# HaemaLink Spring Boot backend - production container image
#
# Build context: the backend/ directory (Render "Root Directory" = backend).
#   docker build -t haemalink-backend ./backend
#
# Nothing sensitive is baked into the image. The datasource URL/username/
# password, JWT/OTP secrets, CORS origins, Flyway settings and SERVER_PORT are
# all supplied at runtime through environment variables (see
# src/main/resources/application.properties).
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1 - build the executable Spring Boot JAR with Maven on JDK 21
# -----------------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-21 AS build

WORKDIR /workspace

# Resolve dependencies in their own layer so source edits do not re-download the
# whole dependency tree. This step is a cache warm-up only and is allowed to
# fail; the real build below resolves anything it could not.
COPY pom.xml ./
RUN mvn -B -ntp -DskipTests dependency:go-offline || true

# Production sources only. src/test is deliberately excluded: the automated
# suite requires a live MySQL instance and src/test/resources carries local test
# credentials, which must never enter an image layer.
COPY src/main ./src/main

# Tests are skipped because they require a live database.
# Produces target/backend-0.0.1-SNAPSHOT.jar (executable Spring Boot JAR).
RUN mvn -B -ntp -DskipTests package

# -----------------------------------------------------------------------------
# Stage 2 - minimal Java 21 runtime
# -----------------------------------------------------------------------------
FROM eclipse-temurin:21-jre-jammy AS runtime

# Unprivileged runtime account.
RUN groupadd --system --gid 1001 haemalink && useradd --system --uid 1001 --gid haemalink --no-create-home --shell /usr/sbin/nologin haemalink

WORKDIR /app

COPY --from=build /workspace/target/backend-0.0.1-SNAPSHOT.jar /app/backend-0.0.1-SNAPSHOT.jar

# Documentation only. The application binds to the port supplied through the
# SERVER_PORT environment variable (Spring relaxed binding maps SERVER_PORT to
# server.port). 8085 is just the default when none is provided.
EXPOSE 8085
ENV SERVER_PORT=8085

USER 1001:1001

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "/app/backend-0.0.1-SNAPSHOT.jar"]
