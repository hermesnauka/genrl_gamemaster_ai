package com.genrl.gamemaster.sim.dto;

/** The nested {@code genome} object in the /api/v1/evaluate request body. */
public record GenomeDto(double[] weights) {
}
