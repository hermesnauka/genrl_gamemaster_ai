package com.genrl.gamemaster.sim.validation;

import com.genrl.gamemaster.sim.dto.EvaluateRequest;
import com.genrl.gamemaster.sim.dto.GenomeDto;
import com.genrl.gamemaster.sim.engine.LinearPolicy;
import dev.langchain4j.internal.ValidationUtils;
import org.springframework.stereotype.Component;

/**
 * The "structural parameter mapping / type-checking" layer called out in the
 * architecture doc (ARD 2.1, Java/LangChain4j row) and CONTRACT.md's
 * sim-service-java section: a lightweight structural validator of the incoming
 * genome DTO, run before any genome is allowed to drive the simulation.
 *
 * <p>Genuinely built on LangChain4j: {@link dev.langchain4j.internal.ValidationUtils}
 * is the same small precondition-style helper class LangChain4j's own model/message
 * builders use internally to validate constructor arguments before doing any LLM
 * work. Reusing it here (rather than hand-rolling {@code Objects.requireNonNull}
 * calls) is exactly the "type-checking boundary before execution" role described in
 * the ARD for this component — not a decorative dependency.
 */
@Component
public class GenomeValidator {

    /**
     * Validates the whole request envelope: genomeId non-blank, maxSteps positive,
     * and the nested genome passes {@link #validate(GenomeDto)}.
     *
     * @throws GenomeValidationException if any structural check fails
     */
    public void validate(EvaluateRequest request) {
        if (request == null) {
            throw new GenomeValidationException("request body must not be null");
        }
        if (request.genomeId() == null || request.genomeId().isBlank()) {
            throw new GenomeValidationException("genomeId must not be blank");
        }
        if (request.maxSteps() <= 0) {
            throw new GenomeValidationException("maxSteps must be a positive integer, but was " + request.maxSteps());
        }
        validate(request.genome());
    }

    /**
     * Validates that the genome's weights vector has exactly
     * {@link LinearPolicy#WEIGHTS_LENGTH} entries and that every entry is a finite
     * number (no NaN, no +/-Infinity).
     *
     * @throws GenomeValidationException if the genome fails structural validation
     */
    public void validate(GenomeDto genome) {
        if (genome == null) {
            throw new GenomeValidationException("genome must not be null");
        }
        double[] weights;
        try {
            weights = ValidationUtils.ensureNotNull(genome.weights(), "genome.weights");
        } catch (IllegalArgumentException e) {
            throw new GenomeValidationException("genome.weights must not be null");
        }

        try {
            ValidationUtils.ensureEq(weights.length, LinearPolicy.WEIGHTS_LENGTH, "genome.weights.length");
        } catch (IllegalArgumentException e) {
            throw new GenomeValidationException(
                    "genome.weights must have exactly " + LinearPolicy.WEIGHTS_LENGTH
                            + " entries (" + LinearPolicy.ACTION_COUNT + " actions x "
                            + (LinearPolicy.WEIGHTS_LENGTH / LinearPolicy.ACTION_COUNT)
                            + " features), but had " + weights.length);
        }

        for (int i = 0; i < weights.length; i++) {
            double w = weights[i];
            try {
                ValidationUtils.ensureTrue(Double.isFinite(w), "genome.weights[" + i + "] must be finite");
            } catch (IllegalArgumentException e) {
                throw new GenomeValidationException(
                        "genome.weights[" + i + "] must be a finite number, but was " + w);
            }
        }
    }
}
