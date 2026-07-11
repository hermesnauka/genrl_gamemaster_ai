package com.genrl.gamemaster.sim.web;

import com.genrl.gamemaster.sim.validation.GenomeValidationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

/** Turns validation failures into a small, consistent JSON error body instead of a stack trace. */
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(GenomeValidationException.class)
    public ResponseEntity<Map<String, String>> handleGenomeValidation(GenomeValidationException e) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgument(IllegalArgumentException e) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
    }
}
