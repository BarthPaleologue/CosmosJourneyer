import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getSunModel } from "@/backend/universe/customSystems/sol/sun";

import type { Textures } from "@/frontend/assets/textures";
import { createTexturePools } from "@/frontend/assets/textures/texturePools";
import type { SystemEntity } from "@/frontend/systemEntity/systemEntity";
import type { OrbitalObject } from "@/frontend/universe/architecture/orbitalObject";
import { Star } from "@/frontend/universe/stellarObjects/star/star";

import { getVestaModel } from "@/modules/vesta/vesta";

import { getMissionKnownTargets } from "./createTargets";
import { TargetType } from "./target";
import type { Target } from "./target";
import { TargetAcquisition } from "./targetContact";
import type { TargetContribution } from "./targetContact";

describe("mission guidance targets", () => {
    let engine: NullEngine;
    let scene: Scene;
    beforeEach(() => {
        engine = new NullEngine();
        scene = new Scene(engine);
    });
    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    /** @returns Current-system models and target factories for mission guidance. */
    function createFixture() {
        const { starSystem, systemEntities } = getVestaModel();
        const model = systemEntities[0];
        if (model === undefined) {
            throw new Error("Vesta needs a system entity");
        }
        const transform = new TransformNode("entity", scene);
        const entity: SystemEntity = {
            model,
            content: { getTransform: () => transform, dispose: () => {} },
            placement: { type: "onSurface", getTransform: () => transform },
        };
        const contributions: Array<TargetContribution> = [
            {
                target: {
                    type: TargetType.CUSTOM,
                    properName: model.name,
                    getTransform: () => transform,
                    getBoundingRadius: () => meters(1),
                },
                acquisition: TargetAcquisition.KNOWN,
            },
            {
                target: {
                    type: TargetType.ANOMALY,
                    getTransform: () => transform,
                    getBoundingRadius: () => meters(1),
                },
                acquisition: TargetAcquisition.SENSOR,
            },
        ];
        const targets: Array<Target> = contributions.map((contribution) => contribution.target);
        const factory = vi.fn(() => contributions);
        const system = {
            coordinates: starSystem.coordinates,
            getOrbitalObjectById: vi.fn<() => OrbitalObject | undefined>(() => undefined),
            getSystemEntities: () => [entity],
        };
        const id: UniverseObjectId = { systemCoordinates: { ...starSystem.coordinates }, idInSystem: model.id };
        return { system, entity, factory, targets, id, transform };
    }

    /**
     * Builds the texture bundle a star needs, leaving the groups the star never reads unimplemented.
     * @returns A fully typed texture bundle with a real star-material LUT pool.
     */
    function createStarTextures(): Textures {
        return {
            get terrains(): Textures["terrains"] {
                throw new Error("Terrain textures are not used by this fixture");
            },
            get water(): Textures["water"] {
                throw new Error("Water textures are not used by this fixture");
            },
            get particles(): Textures["particles"] {
                throw new Error("Particle textures are not used by this fixture");
            },
            get materials(): Textures["materials"] {
                throw new Error("Material textures are not used by this fixture");
            },
            get gasPlanet(): Textures["gasPlanet"] {
                throw new Error("Gas planet textures are not used by this fixture");
            },
            get rings(): Textures["rings"] {
                throw new Error("Ring textures are not used by this fixture");
            },
            get environment(): Textures["environment"] {
                throw new Error("Environment textures are not used by this fixture");
            },
            get noises(): Textures["noises"] {
                throw new Error("Noise textures are not used by this fixture");
            },
            get ui(): Textures["ui"] {
                throw new Error("UI textures are not used by this fixture");
            },
            get empty(): Textures["empty"] {
                throw new Error("The empty texture is not used by this fixture");
            },
            pools: createTexturePools(scene),
        };
    }

    it("resolves an entity ID through its module factory and keeps all of its targets", () => {
        const { system, entity, factory, targets, id } = createFixture();
        expect(getMissionKnownTargets([{ getGuidanceTargetObjectIds: () => [id] }], system, factory)).toEqual(targets);
        expect(factory).toHaveBeenCalledExactlyOnceWith(entity);
    });

    it("ignores targets in another system and missing IDs", () => {
        const { system, factory, id } = createFixture();
        const elsewhere = { ...id, systemCoordinates: { ...id.systemCoordinates, starSectorX: 100 } };
        const missing = { ...id, idInSystem: "missing" };
        expect(
            getMissionKnownTargets([{ getGuidanceTargetObjectIds: () => [elsewhere, missing] }], system, factory),
        ).toEqual([]);
        expect(factory).not.toHaveBeenCalled();
    });

    it("keeps orbital object targets ahead of entities with the same local ID", () => {
        const { system, factory, id } = createFixture();
        const model = getSunModel();
        const star = new Star(model, createStarTextures(), scene);
        system.getOrbitalObjectById.mockReturnValue(star);
        const targets = getMissionKnownTargets([{ getGuidanceTargetObjectIds: () => [id] }], system, factory);
        expect(targets).toHaveLength(1);
        expect(targets[0]).toMatchObject({ type: TargetType.STAR, properName: model.name });
        expect(targets[0]?.getTransform()).toBe(star.getTransform());
        expect(factory).not.toHaveBeenCalled();
    });

    it("omits entities without registered targets and empty mission lists", () => {
        const { system, factory, id } = createFixture();
        factory.mockReturnValue([]);
        expect(getMissionKnownTargets([{ getGuidanceTargetObjectIds: () => [id] }], system, factory)).toEqual([]);
        factory.mockClear();
        expect(getMissionKnownTargets([], system, factory)).toEqual([]);
        expect(factory).not.toHaveBeenCalled();
    });
});
