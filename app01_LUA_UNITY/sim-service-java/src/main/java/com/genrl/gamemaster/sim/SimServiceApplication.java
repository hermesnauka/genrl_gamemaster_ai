package com.genrl.gamemaster.sim;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Entry point for sim-service-java: a headless Pacman-clone game engine used to
 * evaluate GA genomes for the GenRL GameMaster AI project.
 *
 * See ../CONTRACT.md ("sim-service-java" section) for the cross-service contract
 * this service implements: POST /api/v1/evaluate and GET /api/v1/health on port 8081.
 */
@SpringBootApplication
public class SimServiceApplication {

    public static void main(String[] args) {
        SpringApplication.run(SimServiceApplication.class, args);
    }
}
