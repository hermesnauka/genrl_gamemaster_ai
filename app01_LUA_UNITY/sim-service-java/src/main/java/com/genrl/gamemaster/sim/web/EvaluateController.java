package com.genrl.gamemaster.sim.web;

import com.genrl.gamemaster.sim.dto.EvaluateRequest;
import com.genrl.gamemaster.sim.dto.EvaluateResponse;
import com.genrl.gamemaster.sim.dto.HealthResponse;
import com.genrl.gamemaster.sim.engine.EvaluationResult;
import com.genrl.gamemaster.sim.engine.GenomeEvaluator;
import com.genrl.gamemaster.sim.validation.GenomeValidator;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Implements the sim-service-java section of CONTRACT.md:
 * POST /api/v1/evaluate and GET /api/v1/health.
 */
@RestController
@RequestMapping("/api/v1")
public class EvaluateController {

    private final GenomeValidator genomeValidator;
    private final GenomeEvaluator genomeEvaluator;

    public EvaluateController(GenomeValidator genomeValidator, GenomeEvaluator genomeEvaluator) {
        this.genomeValidator = genomeValidator;
        this.genomeEvaluator = genomeEvaluator;
    }

    @GetMapping("/health")
    public HealthResponse health() {
        return HealthResponse.ok();
    }

    @PostMapping("/evaluate")
    public EvaluateResponse evaluate(@Valid @RequestBody EvaluateRequest request) {
        genomeValidator.validate(request.genome());

        EvaluationResult result = genomeEvaluator.evaluate(request.genome().weights(), request.maxSteps());

        return new EvaluateResponse(
                request.genomeId(),
                result.fitness(),
                result.score(),
                result.steps(),
                result.survived(),
                result.terminationReason().wireValue());
    }
}
