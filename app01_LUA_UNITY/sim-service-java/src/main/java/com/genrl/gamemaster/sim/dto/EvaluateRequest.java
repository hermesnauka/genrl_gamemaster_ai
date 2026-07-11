package com.genrl.gamemaster.sim.dto;

/**
 * POST /api/v1/evaluate request body, matching CONTRACT.md's sim-service-java
 * section exactly:
 * {@code { "genomeId": "...", "genome": { "weights": [...] }, "maxSteps": 500 }}
 *
 * <p>Structural checks (genomeId non-blank, genome present, maxSteps positive,
 * weights vector well-formed) are performed explicitly in
 * {@link com.genrl.gamemaster.sim.web.EvaluateController} and
 * {@link com.genrl.gamemaster.sim.validation.GenomeValidator} rather than via
 * Bean Validation annotations, since this service intentionally has no
 * spring-boot-starter-validation dependency (LangChain4j's own
 * {@code ValidationUtils} already covers the genome-shape checks called out in
 * CONTRACT.md, so a second validation framework would be redundant).
 */
public record EvaluateRequest(
        String genomeId,
        GenomeDto genome,
        int maxSteps) {
}
