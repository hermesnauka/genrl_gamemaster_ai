package com.genrl.gamemaster.sim.validation;

/** Thrown when an incoming genome fails structural validation (see {@link GenomeValidator}). */
public class GenomeValidationException extends RuntimeException {

    public GenomeValidationException(String message) {
        super(message);
    }
}
