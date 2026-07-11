package com.genrl.gamemaster.sim.dto;

/**
 * POST /api/v1/evaluate response body, matching CONTRACT.md exactly:
 * {@code { "genomeId", "fitness", "score", "steps", "survived", "terminationReason" }}
 */
public record EvaluateResponse(
        String genomeId,
        double fitness,
        int score,
        int steps,
        boolean survived,
        String terminationReason) {
}
