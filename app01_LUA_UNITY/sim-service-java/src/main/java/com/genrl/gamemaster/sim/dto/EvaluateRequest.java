package com.genrl.gamemaster.sim.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/**
 * POST /api/v1/evaluate request body, matching CONTRACT.md's sim-service-java
 * section exactly:
 * {@code { "genomeId": "...", "genome": { "weights": [...] }, "maxSteps": 500 }}
 */
public record EvaluateRequest(
        @NotBlank String genomeId,
        @NotNull @Valid GenomeDto genome,
        @Positive int maxSteps) {
}
