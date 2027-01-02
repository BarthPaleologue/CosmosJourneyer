import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { meters, metersPerSecond } from "@cosmos-journeyer/physics";
import type { StarModel } from "@cosmos-journeyer/universe-model";
import { describe, expect, it } from "vitest";

import { getSunModel } from "@/backend/universe/customSystems/sol/sun";

import type { Textures } from "@/frontend/assets/textures";
import { createTexturePools } from "@/frontend/assets/textures/texturePools";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";
import { Star } from "@/frontend/universe/stellarObjects/star/star";
import type { SpaceObject } from "@/frontend/universe/systemObject";

import { canClearNearestObject, canEngageWarpDriveThroughInfluences, predictWarpPath } from "./warpDriveUtils";

/**
 * Builds the texture bundle a ringed star needs, leaving the groups the star never reads unimplemented.
 * @param scene Scene that owns the ring textures and pooled procedural textures.
 * @returns A fully typed texture bundle with real ring textures and a real star-material LUT pool.
 */
function createStarTextures(scene: Scene): Textures {
    const texture = new Texture(null, scene);
    return {
        /* eslint-disable cosmos/explicit-property-access -- This fixture fails immediately if an unused asset is read. */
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
        rings: { saturn: texture, uranus: texture },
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
        /* eslint-enable cosmos/explicit-property-access */
        pools: createTexturePools(scene),
    };
}

describe("warp clearance near entity geometry", () => {
    it.each([
        { position: 0, yaw: 0, speed: 0, allowed: false },
        { position: -103, yaw: 0, speed: 0, allowed: false },
        { position: -200, yaw: 0, speed: 0, allowed: true },
        { position: -200, yaw: 0, speed: 400, allowed: false },
        { position: -200, yaw: Math.PI, speed: 400, allowed: true },
    ])("at z=$position with yaw=$yaw and speed=$speed allows warp=$allowed", ({ position, yaw, speed, allowed }) => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const ship = new TransformNode("ship", scene);
        ship.position.z = position;
        Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, ensureRotationQuaternion(ship));
        ship.computeWorldMatrix(true);
        const station = new TransformNode("station", scene);
        const object: SpaceObject = {
            kind: "systemObject",
            object: {
                id: "station",
                name: "Station",
                getTransform: () => station,
                getBoundingRadius: () => meters(100),
            },
        };
        try {
            const path = predictWarpPath(ship, metersPerSecond(speed));
            expect(canClearNearestObject(path, null, object) && canEngageWarpDriveThroughInfluences(path, [])).toBe(
                allowed,
            );
        } finally {
            scene.dispose();
            engine.dispose();
        }
    });
    it.each([
        { height: 0, speed: 0, allowed: false },
        { height: 1200, speed: 5000, allowed: false },
        { height: 1200, speed: 0, allowed: true },
    ])("preserves orbital ring clearance at height $height and speed $speed", ({ height, speed, allowed }) => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const ship = new TransformNode("ship", scene);
        ship.position.set(250, height, 0);
        Quaternion.RotationAxisToRef(Vector3.Right(), Math.PI / 2, ensureRotationQuaternion(ship));
        ship.computeWorldMatrix(true);
        const planet = new Star(
            {
                ...getSunModel(),
                radius: meters(100),
                rings: { type: "textured", textureId: "saturn", innerRadius: meters(200), outerRadius: meters(300) },
            } satisfies StarModel,
            createStarTextures(scene),
            scene,
        );
        const object: SpaceObject = {
            kind: "orbitalObject",
            object: planet,
        };
        try {
            const ringInfluence = {
                type: "ring" as const,
                volume: {
                    center: planet.getTransform().getAbsolutePosition().clone(),
                    normal: Vector3.Up(),
                    innerRadius: meters(200),
                    outerRadius: meters(300),
                    halfThickness: meters(1000),
                },
            };
            const path = predictWarpPath(ship, metersPerSecond(speed));
            expect(
                canClearNearestObject(path, null, object) && canEngageWarpDriveThroughInfluences(path, [ringInfluence]),
            ).toBe(allowed);
        } finally {
            scene.dispose();
            engine.dispose();
        }
    });
    it("does not restrict warp without a contributed ring influence", () => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const ship = new TransformNode("ship", scene);
        ship.position.set(250, 0, 0);
        ship.computeWorldMatrix(true);
        const planet = new Star(
            {
                ...getSunModel(),
                radius: meters(100),
                rings: { type: "textured", textureId: "saturn", innerRadius: meters(200), outerRadius: meters(300) },
            } satisfies StarModel,
            createStarTextures(scene),
            scene,
        );
        const object: SpaceObject = { kind: "orbitalObject", object: planet };
        try {
            const path = predictWarpPath(ship, metersPerSecond(0));
            expect(canClearNearestObject(path, null, object) && canEngageWarpDriveThroughInfluences(path, [])).toBe(
                true,
            );
        } finally {
            scene.dispose();
            engine.dispose();
        }
    });
    it.each([
        { position: -200, yaw: 0, speed: 400, allowed: false },
        { position: -200, yaw: Math.PI, speed: 400, allowed: true },
        { position: -50, yaw: Math.PI, speed: 0, allowed: false },
    ])(
        "applies solid influence clearance at z=$position with yaw=$yaw and speed=$speed allows warp=$allowed",
        ({ position, yaw, speed, allowed }) => {
            const engine = new NullEngine();
            const scene = new Scene(engine);
            const ship = new TransformNode("ship", scene);
            ship.position.z = position;
            Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, ensureRotationQuaternion(ship));
            ship.computeWorldMatrix(true);
            const solidInfluence = {
                type: "solid" as const,
                volume: { center: Vector3.Zero(), radius: meters(100) },
            };
            try {
                const path = predictWarpPath(ship, metersPerSecond(speed));
                expect(canEngageWarpDriveThroughInfluences(path, [solidInfluence])).toBe(allowed);
            } finally {
                scene.dispose();
                engine.dispose();
            }
        },
    );
});
