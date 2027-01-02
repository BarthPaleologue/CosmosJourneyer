import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { lightYears, meters, seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";
import { getRngFromSeed } from "@cosmos-journeyer/random";
import { beforeEach, describe, expect, it } from "vitest";

import { MissionSerializedSchema } from "@/backend/missions/missionSerialized";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getSaturnModel } from "@/backend/universe/customSystems/sol/saturn";
import { getSolSystemModel } from "@/backend/universe/customSystems/sol/sol";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { ModuleAssets } from "@/frontend/assets/moduleAssets";
import type { Objects } from "@/frontend/assets/objects";
import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";
import type { MissionGenerationContext } from "@/frontend/missions/missionProvider";
import { MissionService } from "@/frontend/missions/missionService";
import { Player } from "@/frontend/player/player";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import type { SystemEntity } from "@/frontend/systemEntity/systemEntity";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";
import { createTestTerrainSystem } from "@/frontend/test/terrainSystem";
import { CustomOrbitalObject } from "@/frontend/universe/customOrbitalObject";
import { KeplerianOrbitalSimulation } from "@/frontend/universe/keplerianOrbitalSimulation";
import type { SystemView } from "@/frontend/universe/systemView";

import { I18n } from "@/i18n";
import { setupModules } from "@/modules/moduleLoader";

import { AsteroidField } from "./asteroidField";
import { generateAsteroidFieldModels, getAsteroidFieldEntityId } from "./asteroidFieldModel";
import { AsteroidPatch } from "./asteroidPatch";
import { AsteroidFieldsModule } from "./index";
import { AsteroidFieldMissionType, generateAsteroidFieldMissions } from "./missions/generateAsteroidFieldMissions";

/**
 * @returns Minimal rendering assets exposing only the shared asteroid list.
 */
function createTestAssets(): RenderingAssets {
    const objects: Objects = {
        get crate(): Objects["crate"] {
            throw new Error("Unused object asset");
        },
        get grassBlades(): Objects["grassBlades"] {
            throw new Error("Unused object asset");
        },
        get wanderer(): Objects["wanderer"] {
            throw new Error("Unused object asset");
        },
        get butterfly(): Objects["butterfly"] {
            throw new Error("Unused object asset");
        },
        get banana(): Objects["banana"] {
            throw new Error("Unused object asset");
        },
        get humanoids(): Objects["humanoids"] {
            throw new Error("Unused object asset");
        },
        get rock(): Objects["rock"] {
            throw new Error("Unused object asset");
        },
        asteroids: [],
        get tree(): Objects["tree"] {
            throw new Error("Unused object asset");
        },
        get stationEngine(): Objects["stationEngine"] {
            throw new Error("Unused object asset");
        },
    };
    return {
        objects,
        get textures(): RenderingAssets["textures"] {
            throw new Error("Unused texture asset");
        },
        get materials(): RenderingAssets["materials"] {
            throw new Error("Unused material asset");
        },
    };
}

describe("asteroid fields module", () => {
    const sol = getSolSystemModel();
    const stationId = { systemCoordinates: sol.coordinates, idInSystem: "station" };
    const timestamp = Date.UTC(2026, 10, 12, 12);
    let backend: UniverseBackend;
    let processors: SystemEntityProcessors;
    let loader: SystemEntityLoader;
    let missions: MissionService;
    let i18n: I18n;

    beforeEach(async () => {
        backend = new UniverseBackend(new SystemEntityBackend());
        backend.registerAuthoredSystem(sol);
        processors = new SystemEntityProcessors();
        loader = new SystemEntityLoader();
        missions = new MissionService();
        i18n = await I18n.New();
        const api = createGameModuleApi(
            backend,
            loader,
            processors,
            new ModuleAssetRegistry(),
            new StarMapSystemInfoRegistry(),
            i18n,
            missions,
        );
        const result = setupModules([AsteroidFieldsModule], api);
        if (!result.success) {
            throw result.error;
        }
    });

    it("registers one unique procedural asteroid field entity per ring-bearing body", () => {
        const content = backend.getSystemContentModelAt(sol.coordinates);
        if (content === null) {
            throw new Error("Expected Sol content");
        }
        const fields = content.entities.filter((entity) => entity.content.type === "asteroidField");
        expect(fields.map((field) => field.placement)).toEqual([
            { type: "inFrame", parentId: "saturn" },
            { type: "inFrame", parentId: "uranus" },
        ]);
        expect(new Set(fields.map((field) => field.id)).size).toBe(fields.length);
        expect(fields[0]?.id).toBe(getAsteroidFieldEntityId("saturn"));
        expect(fields).toEqual(generateAsteroidFieldModels(sol));
    });

    it("adds asteroid field missions only when the module is active and uses preserved categories", () => {
        const withoutModule = new MissionService();
        const playerWithoutModule = Player.Default(backend, withoutModule);
        const absentResult = withoutModule.generateMissions(stationId, backend, playerWithoutModule, timestamp);
        if (!absentResult.success) {
            throw absentResult.error;
        }
        expect(absentResult.value.some((mission) => mission.missionType === AsteroidFieldMissionType)).toBe(false);

        const player = Player.Default(backend, missions);
        const result = missions.generateMissions(stationId, backend, player, timestamp);
        if (!result.success) {
            throw result.error;
        }
        const asteroidOffers = result.value.filter((mission) => mission.missionType === AsteroidFieldMissionType);
        expect(asteroidOffers.length).toBeGreaterThan(0);
        expect(asteroidOffers.map((mission) => mission.serialize().tree)).toEqual([
            {
                type: "asteroid_field",
                state: "notInSystem",
                objectId: { systemCoordinates: sol.coordinates, idInSystem: "saturn" },
            },
            {
                type: "asteroid_field",
                state: "notInSystem",
                objectId: { systemCoordinates: sol.coordinates, idInSystem: "uranus" },
            },
        ]);
        for (const offer of asteroidOffers) {
            expect(offer.getTypeString(i18n.getT(), missions)).toBe("Asteroid field trek");
            for (const target of offer.getTargetSystems()) {
                expect(target).toEqual(sol.coordinates);
            }
            const restored = missions.deserializeMission(offer.serialize(), backend);
            expect(restored.type).toBe("available");
            if (restored.type === "available") {
                expect(restored.mission.equals(offer)).toBe(true);
            }
        }
    });

    it("migrates legacy numeric asteroid-field discriminators and states", () => {
        const legacyMission = MissionSerializedSchema.parse({
            missionGiver: stationId,
            reward: 1500,
            type: 2,
            tree: {
                type: 2,
                objectId: { systemCoordinates: sol.coordinates, idInSystem: "saturn" },
                state: 0,
            },
        });
        expect(legacyMission.type).toBe("sightSeeingAsteroidField");
        expect(legacyMission.tree.type).toBe("asteroid_field");

        const restored = missions.deserializeMission(legacyMission, backend);
        expect(restored.type).toBe("available");
        if (restored.type !== "available") {
            throw new Error("Expected legacy asteroid mission to restore");
        }
        expect(restored.mission.serialize()).toMatchObject({
            type: "sightSeeingAsteroidField",
            tree: {
                type: "asteroid_field",
                state: "notInSystem",
                objectId: { systemCoordinates: sol.coordinates, idInSystem: "saturn" },
            },
        });
    });

    it("preserves missions whose universe target no longer exists without completing them", () => {
        const missingTargetMission = MissionSerializedSchema.parse({
            missionGiver: stationId,
            reward: 2500,
            type: "sightSeeingAsteroidField",
            tree: {
                type: "asteroid_field",
                objectId: { systemCoordinates: sol.coordinates, idInSystem: "removed-planet" },
                state: "notInSystem",
            },
        });
        const result = missions.deserializeMission(missingTargetMission, backend);
        expect(result).toMatchObject({
            type: "unavailable",
            reason: "missingTarget",
            discriminator: "asteroid_field",
        });

        const player = Player.Default(backend, missions);
        const savedPlayer = Player.Serialize(player);
        const restored = Player.Deserialize(
            { ...savedPlayer, currentMissions: [missingTargetMission] },
            backend,
            missions,
        );
        expect(restored.currentMissions).toEqual([]);
        expect(restored.completedMissions).toEqual([]);
        expect(restored.unavailableCurrentMissions).toEqual([missingTargetMission]);
        expect(Player.Serialize(restored).currentMissions).toEqual([missingTargetMission]);
        expect(restored.getBalance()).toBe(Player.DEFAULT_BALANCE);
    });

    it("selects mission targets from asteroid field entity models rather than ring assumptions", () => {
        const context: MissionGenerationContext = {
            missionGiver: stationId,
            targetSystem: { system: sol, entities: [] },
            universeBackend: backend,
            distance: lightYears(0),
            systemPosition: Vector3.Zero(),
            rng: getRngFromSeed(1),
        };
        expect(generateAsteroidFieldMissions(context)).toEqual([]);

        const contextWithEntities: MissionGenerationContext = {
            ...context,
            targetSystem: { system: sol, entities: generateAsteroidFieldModels(sol) },
        };
        const offers = generateAsteroidFieldMissions(contextWithEntities);
        expect(offers).toHaveLength(2);
        expect(offers.map((mission) => mission.serialize().tree)).toEqual([
            {
                type: "asteroid_field",
                state: "notInSystem",
                objectId: { systemCoordinates: sol.coordinates, idInSystem: "saturn" },
            },
            {
                type: "asteroid_field",
                state: "notInSystem",
                objectId: { systemCoordinates: sol.coordinates, idInSystem: "uranus" },
            },
        ]);
    });

    it("instantiates an in-frame content with its own transform, update lifecycle and warp influence", async () => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const camera = new FreeCamera("camera", Vector3.Zero(), scene);
        const saturn = getSaturnModel([]);
        const parentTransform = new TransformNode("parent", scene);
        parentTransform.position.set(10, 20, 30);

        const parent = new CustomOrbitalObject(parentTransform, {
            type: "custom",
            id: saturn.id,
            name: saturn.name,
            mass: saturn.mass,
            orbit: saturn.orbit,
            spin: saturn.spin,
        });
        // CustomOrbitalObject resets rotation on construction; rotate the parent frame afterwards.
        Quaternion.RotationAxisToRef(Vector3.Right(), Math.PI / 2, ensureRotationQuaternion(parentTransform));
        parentTransform.computeWorldMatrix(true);

        const assets = createTestAssets();
        const asteroidModel = {
            id: getAsteroidFieldEntityId(saturn.id),
            name: saturn.name,
            content: {
                type: "asteroidField" as const,
                seed: 42,
                innerRadius: meters(74_000_000),
                outerRadius: meters(100_000_000),
            },
            placement: { type: "inFrame" as const, parentId: saturn.id },
        };
        const previousBatchSize = AsteroidPatch.BATCH_SIZE;
        AsteroidPatch.BATCH_SIZE = 0;
        try {
            const loaded = await loader.load([asteroidModel], {
                scene,
                assets,
                moduleAssets: new ModuleAssets([]),
                depthRendererManager: new DepthRendererManager(scene),
                orbitalObjects: [parent],
                orbitalSimulation: new KeplerianOrbitalSimulation([]),
                terrainSystem: createTestTerrainSystem(),
            });
            if (!loaded.success) {
                throw loaded.error;
            }
            const [entity] = loaded.value;
            if (entity === undefined) {
                throw new Error("Expected asteroid field entity");
            }
            const content = entity.content;
            if (!(content instanceof AsteroidField)) {
                throw new Error("Expected AsteroidField content");
            }
            const contentTransform = content.getTransform();
            expect(contentTransform).not.toBe(parentTransform);
            expect(contentTransform.parent).not.toBeNull();
            expect(contentTransform.parent).not.toBe(parentTransform);
            expect(contentTransform.parent?.parent).toBe(parentTransform);

            const ringVolume = content.getRingVolume();
            expect(ringVolume.center.equalsWithEpsilon(parentTransform.getAbsolutePosition())).toBe(true);
            const expectedNormal = Vector3.TransformNormal(Vector3.Up(), parentTransform.getWorldMatrix()).normalize();
            expect(expectedNormal.equalsWithEpsilon(Vector3.Up())).toBe(false);
            expect(ringVolume.normal.equalsWithEpsilon(expectedNormal)).toBe(true);

            parentTransform.position.set(-50, 0, 0);
            parentTransform.computeWorldMatrix(true);
            contentTransform.computeWorldMatrix(true);
            expect(content.getRingVolume().center.equalsWithEpsilon(new Vector3(-50, 0, 0))).toBe(true);

            const influences = processors.warpInfluences.dispatch(entity);
            expect(influences).toHaveLength(1);
            expect(influences[0]).toMatchObject({
                type: "ring",
                volume: {
                    innerRadius: meters(74_000_000),
                    outerRadius: meters(100_000_000),
                },
            });
            const ringVolumes = processors.ringVolumes.dispatch(entity);
            expect(ringVolumes).toHaveLength(1);
            expect(ringVolumes[0]?.center.equalsWithEpsilon(content.getRingVolume().center)).toBe(true);

            const systemView: SystemView = {
                model: { system: sol, entities: [asteroidModel] },
                getPosition: () => undefined,
            };
            const observerPosition = new Vector3(90_000_000, 0, 0);
            processors.updateEntities([entity], {
                camera,
                observerPosition,
                deltaSeconds: seconds(1),
                system: systemView,
            });

            const fakeTransform = new TransformNode("fakeField", scene);
            const observedUpdates: Array<{ readonly observerPosition: Vector3; readonly deltaSeconds: Seconds }> = [];
            const fakeContent = {
                getTransform: () => fakeTransform,
                dispose: () => {
                    fakeTransform.dispose();
                },
                update: (position: Vector3, delta: Seconds) => {
                    observedUpdates.push({ observerPosition: position, deltaSeconds: delta });
                },
            };
            const fakeModel = {
                id: "fakeAsteroidField",
                name: "Fake asteroid field",
                content: { type: "asteroidField" as const, seed: 0, innerRadius: meters(1), outerRadius: meters(2) },
                placement: { type: "inFrame" as const, parentId: "body" },
            };
            const fakeEntity: SystemEntity = {
                model: fakeModel,
                content: fakeContent,
                placement: { type: "inFrame", getTransform: () => fakeTransform },
            };
            const forwardedPosition = new Vector3(1, 2, 3);
            processors.updateEntities([fakeEntity], {
                camera,
                observerPosition: forwardedPosition,
                deltaSeconds: seconds(2),
                system: systemView,
            });
            expect(observedUpdates).toEqual([{ observerPosition: forwardedPosition, deltaSeconds: seconds(2) }]);

            content.dispose();
            expect(contentTransform.isDisposed()).toBe(true);
            expect(parentTransform.isDisposed()).toBe(false);
        } finally {
            AsteroidPatch.BATCH_SIZE = previousBatchSize;
            scene.dispose();
            engine.dispose();
        }
    });

    it("keeps stable asteroid distribution for an existing seed", () => {
        const createBuffer = (seed: number) =>
            AsteroidField.CreateAsteroidBuffer(
                Vector3.Zero(),
                15,
                30_000,
                2_000,
                10_000,
                50_000,
                10,
                getRngFromSeed(seed),
            );

        const first = createBuffer(42);
        const second = createBuffer(42);
        expect(second).toEqual(first);
        expect(first[0].length).toBeGreaterThan(0);
        expect(createBuffer(43)).not.toEqual(first);
    });
});
