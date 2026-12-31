import { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import { Bone } from "@babylonjs/core/Bones/bone";
import { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { CubeTexture } from "@babylonjs/core/Materials/Textures/cubeTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { PhysicsShapeConvexHull } from "@babylonjs/core/Physics/v2/physicsShape";
import type { Scene } from "@babylonjs/core/scene";
import { ok } from "@cosmos-journeyer/typescript";

import type { Materials } from "@/frontend/assets/materials";
import type { Objects } from "@/frontend/assets/objects";
import type { HumanoidAnimations, HumanoidInstance } from "@/frontend/assets/objects/humanoids";
import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import type { Textures } from "@/frontend/assets/textures";
import { createTexturePools } from "@/frontend/assets/textures/texturePools";

/**
 * Builds a fully typed rendering-assets stand-in backed by real Babylon.js objects.
 * Members that the tests never touch throw when accessed, like in `systemEntityLoader.spec.ts`.
 * @param scene Scene that owns the created meshes and textures.
 * @returns A complete `RenderingAssets` value.
 */
export function createTestRenderingAssets(scene: Scene): RenderingAssets {
    const wanderer = MeshBuilder.CreateBox("wanderer", { size: 2 }, scene);
    const frame = MeshBuilder.CreateBox("frame", { size: 1 }, scene);
    frame.parent = wanderer;
    const thruster = MeshBuilder.CreateBox("mainThruster", { size: 0.2 }, scene);
    thruster.parent = frame;
    const objects: Objects = {
        crate: MeshBuilder.CreateBox("crate", { size: 1 }, scene),
        grassBlades: [
            MeshBuilder.CreateBox("grassBlade0", { size: 1 }, scene),
            MeshBuilder.CreateBox("grassBlade1", { size: 1 }, scene),
        ],
        wanderer,
        butterfly: MeshBuilder.CreateBox("butterfly", { size: 1 }, scene),
        banana: MeshBuilder.CreateBox("banana", { size: 1 }, scene),
        humanoids: {
            placeholder: { spawn: () => ok(createTestHumanoid(scene)) },
            astronaut: { spawn: () => ok(createTestHumanoid(scene)) },
        },
        rock: { mesh: MeshBuilder.CreateBox("rock", { size: 1 }, scene), sizeToShape: new Map() },
        asteroids: [],
        tree: MeshBuilder.CreateBox("tree", { size: 1 }, scene),
        stationEngine: {
            mesh: MeshBuilder.CreateBox("stationEngine", { size: 1 }, scene),
            shape: new PhysicsShapeConvexHull(MeshBuilder.CreateBox("stationEngineShape", { size: 1 }, scene), scene),
        },
    };
    const textures: Textures = {
        /* eslint-disable cosmos/explicit-property-access -- This fixture fails immediately if an unused asset is read. */
        get terrains(): Textures["terrains"] {
            throw new Error("Terrain textures are not used in tests");
        },
        get water(): Textures["water"] {
            throw new Error("Water textures are not used in tests");
        },
        get particles(): Textures["particles"] {
            throw new Error("Particle textures are not used in tests");
        },
        get materials(): Textures["materials"] {
            throw new Error("Material textures are not used in tests");
        },
        get gasPlanet(): Textures["gasPlanet"] {
            throw new Error("Gas planet textures are not used in tests");
        },
        get rings(): Textures["rings"] {
            throw new Error("Ring textures are not used in tests");
        },
        environment: { milkyWay: new CubeTexture("", scene) },
        noises: { seamlessPerlin: new Texture(null, scene) },
        get ui(): Textures["ui"] {
            throw new Error("UI textures are not used in tests");
        },
        get empty(): Textures["empty"] {
            throw new Error("The empty texture is not used in tests");
        },
        pools: createTexturePools(scene),
    };
    return {
        textures,
        get materials(): Materials {
            throw new Error("Materials are not used in tests");
        },
        /* eslint-enable cosmos/explicit-property-access */
        objects,
    };
}

/**
 * @param scene Scene that owns the mesh, skeleton and animations.
 * @returns An astronaut model that can be spawned without loading assets.
 */
function createTestHumanoid(scene: Scene): HumanoidInstance {
    const transform = MeshBuilder.CreateBox("character", { size: 1 }, scene);
    const skeleton = new Skeleton("characterSkeleton", "characterSkeletonId", scene);
    transform.skeleton = skeleton;
    const headBone = new Bone("head", skeleton);
    const headAttachment = MeshBuilder.CreateBox("headAttachment", { size: 0.1 }, scene);
    const animations: HumanoidAnimations = {
        idle: new AnimationGroup("idle", scene),
        walk: new AnimationGroup("walk", scene),
        walkBackward: new AnimationGroup("walkBackward", scene),
        dance: new AnimationGroup("dance", scene),
        run: new AnimationGroup("run", scene),
        swim: {
            idle: new AnimationGroup("swimIdle", scene),
            forward: new AnimationGroup("swimForward", scene),
        },
        jump: new AnimationGroup("jump", scene),
        fall: new AnimationGroup("fall", scene),
        skyDive: new AnimationGroup("skyDive", scene),
        sittingOnGroundIdle: new AnimationGroup("sittingOnGroundIdle", scene),
        sittingOnSeatIdle: new AnimationGroup("sittingOnSeatIdle", scene),
        sittingOnSeatToStandingIdle: new AnimationGroup("sittingOnSeatToStandingIdle", scene),
        standingIdleToSittingOnSeat: new AnimationGroup("standingIdleToSittingOnSeat", scene),
    };
    return {
        root: transform,
        head: { bone: headBone, attachmentMesh: headAttachment },
        skeleton,
        animations,
    };
}
