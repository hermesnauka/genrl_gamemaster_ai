package com.genrl.gamemaster.sim.validation;

import com.genrl.gamemaster.sim.dto.GenomeDto;
import com.genrl.gamemaster.sim.engine.LinearPolicy;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class GenomeValidatorTest {

    private final GenomeValidator validator = new GenomeValidator();

    @Test
    void acceptsAWellFormedGenome() {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];
        for (int i = 0; i < weights.length; i++) {
            weights[i] = i * 0.1 - 1.0;
        }
        assertDoesNotThrow(() -> validator.validate(new GenomeDto(weights)));
    }

    @Test
    void rejectsWrongLengthWeights() {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH - 1];
        GenomeValidationException ex = assertThrows(GenomeValidationException.class,
                () -> validator.validate(new GenomeDto(weights)));
        assertContainsIgnoreCase(ex.getMessage(), "exactly");
    }

    @Test
    void rejectsTooLongWeights() {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH + 5];
        assertThrows(GenomeValidationException.class, () -> validator.validate(new GenomeDto(weights)));
    }

    @Test
    void rejectsNaN() {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];
        weights[3] = Double.NaN;
        GenomeValidationException ex = assertThrows(GenomeValidationException.class,
                () -> validator.validate(new GenomeDto(weights)));
        assertContainsIgnoreCase(ex.getMessage(), "finite");
    }

    @Test
    void rejectsPositiveInfinity() {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];
        weights[0] = Double.POSITIVE_INFINITY;
        assertThrows(GenomeValidationException.class, () -> validator.validate(new GenomeDto(weights)));
    }

    @Test
    void rejectsNegativeInfinity() {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];
        weights[weights.length - 1] = Double.NEGATIVE_INFINITY;
        assertThrows(GenomeValidationException.class, () -> validator.validate(new GenomeDto(weights)));
    }

    @Test
    void rejectsNullGenome() {
        assertThrows(GenomeValidationException.class, () -> validator.validate((GenomeDto) null));
    }

    private static void assertContainsIgnoreCase(String haystack, String needle) {
        if (!haystack.toLowerCase().contains(needle.toLowerCase())) {
            throw new AssertionError("Expected message to contain '" + needle + "' but was: " + haystack);
        }
    }
}
