package com.genrl.gamemaster.sim.dto;

/** GET /api/v1/health response body: {@code { "status": "ok" } }. */
public record HealthResponse(String status) {

    public static HealthResponse ok() {
        return new HealthResponse("ok");
    }
}
