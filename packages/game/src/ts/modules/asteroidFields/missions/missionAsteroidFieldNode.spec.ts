import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";

import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getSolSystemModel } from "@/backend/universe/customSystems/sol/sol";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import type { SystemEntity } from "@/frontend/systemEntity/systemEntity";

import { generateAsteroidFieldModels } from "../asteroidFieldModel";
import { MissionAsteroidFieldNode } from "./missionAsteroidFieldNode";
import { AsteroidFieldMissionState } from "./missionAsteroidFieldNodeSerialized";

describe("MissionAsteroidFieldNode", () => {
    it("creates a mission for an asteroid field entity and describes its destination", async () => {
        const system = getSolSystemModel();
        const entityBackend = new SystemEntityBackend();
        entityBackend.registerProcedural(({ system: model }) => generateAsteroidFieldModels(model));
        const universeBackend = new UniverseBackend(entityBackend);
        universeBackend.registerAuthoredSystem(system);
        const planet = system.planets.find((candidate) => candidate.id === "saturn");
        if (planet === undefined) {
            throw new Error("Sol has no Saturn");
        }

        const mission = MissionAsteroidFieldNode.New(
            { systemCoordinates: system.coordinates, idInSystem: planet.id },
            universeBackend,
        );
        expect(mission).not.toBeNull();

        const i18n = createInstance();
        await i18n.init({
            lng: "en-US",
            resources: {
                "en-US": {
                    "module/asteroid-fields": {
                        describeAsteroidFieldTrek: "{{objectName}} in {{systemName}} ({{distance}})",
                    },
                    missions: { common: { here: "here" } },
                },
            },
        });
        expect(mission?.describe(system.coordinates, universeBackend, i18n.getFixedT("en-US"))).toBe(
            `${planet.name} in ${system.name} (here)`,
        );
    });

    it("rejects ringless planets, stellar bodies, missing objects, and planets without an asteroid field entity", () => {
        const system = getSolSystemModel();
        const backendWithoutModule = new UniverseBackend(new SystemEntityBackend());
        backendWithoutModule.registerAuthoredSystem(system);
        expect(
            MissionAsteroidFieldNode.New(
                { systemCoordinates: system.coordinates, idInSystem: "saturn" },
                backendWithoutModule,
            ),
        ).toBeNull();

        const withModule = new UniverseBackend(new SystemEntityBackend());
        withModule.registerAuthoredSystem(system);
        withModule.registerProceduralEntities(({ system: model }) => generateAsteroidFieldModels(model));

        for (const idInSystem of [system.stellarObjects[0].id, "mercury", "missing"]) {
            expect(
                MissionAsteroidFieldNode.New({ systemCoordinates: system.coordinates, idInSystem }, withModule),
            ).toBeNull();
        }
    });

    it("completes when the player reaches the asteroid field represented by the module entity", () => {
        const system = getSolSystemModel();
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const transform = new TransformNode("field", scene);

        const fieldModel = {
            id: "asteroidField:saturn",
            name: "Saturn",
            content: {
                type: "asteroidField" as const,
                seed: 0,
                innerRadius: meters(100),
                outerRadius: meters(200),
            },
            placement: { type: "inFrame" as const, parentId: "saturn" },
        };
        const fieldEntity: SystemEntity = {
            model: fieldModel,
            content: {
                getTransform: () => transform,
                dispose: () => {},
            },
            placement: { type: "inFrame", getTransform: () => transform },
        };

        const backend = new UniverseBackend(new SystemEntityBackend());
        backend.registerAuthoredSystem(system);
        backend.registerProceduralEntities(({ system: model }) => generateAsteroidFieldModels(model));
        const mission = MissionAsteroidFieldNode.New(
            { systemCoordinates: system.coordinates, idInSystem: "saturn" },
            backend,
        );
        if (mission === null) {
            throw new Error("Expected asteroid field mission");
        }

        const context = {
            currentSystem: {
                model: system,
                getSystemEntities: () => [fieldEntity],
            },
            playerPosition: new Vector3(150, 0, 0),
        };
        try {
            mission.updateState(context);
            expect(mission.isCompleted()).toBe(true);
            expect(mission.serialize()).toMatchObject({
                type: "asteroid_field",
                state: AsteroidFieldMissionState.CLOSE_ENOUGH,
                objectId: { systemCoordinates: system.coordinates, idInSystem: "saturn" },
            });

            const farContext = {
                ...context,
                playerPosition: new Vector3(150, 10_000, 0),
            };
            mission.setState(AsteroidFieldMissionState.NOT_IN_SYSTEM);
            mission.updateState(farContext);
            expect(mission.isCompleted()).toBe(false);
            expect(mission.serialize().state).toBe(AsteroidFieldMissionState.TOO_FAR_IN_SYSTEM);
        } finally {
            scene.dispose();
            engine.dispose();
        }
    });
});
