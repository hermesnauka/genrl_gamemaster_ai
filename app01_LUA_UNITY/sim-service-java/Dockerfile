# --- Build stage ---
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

# Leverage layer caching: resolve dependencies before copying source.
COPY pom.xml .
RUN mvn -q -B dependency:go-offline

COPY src ./src
RUN mvn -q -B -DskipTests package

# --- Runtime stage ---
FROM eclipse-temurin:21-jre-jammy
WORKDIR /app

RUN useradd --system --create-home --shell /usr/sbin/nologin simservice
USER simservice

COPY --from=build /build/target/sim-service-java.jar /app/sim-service-java.jar

EXPOSE 8081
ENTRYPOINT ["java", "-jar", "/app/sim-service-java.jar"]
