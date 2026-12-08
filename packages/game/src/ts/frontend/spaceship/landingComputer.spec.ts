import "@babylonjs/core/Physics/physicsEngineComponent";

import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { meters, seconds } from "@cosmos-journeyer/physics";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createHavokForTests } from "@/frontend/helpers/havokTest";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";
import { LandingPadSize } from "@/frontend/universe/orbitalFacility/landingPadProvider";
import type { ILandingPad } from "@/frontend/universe/orbitalFacility/landingPadProvider";

import { getPhysicsEngineV2 } from "@/utils/physicsEngineV2";

import { CollisionMask } from "@/settings";

import { LandingComputer, LandingComputerStatusBit } from "./landingComputer";

describe("LandingComputer", () => {
    let havok: HavokPhysicsWithBindings;
    let engine: NullEngine;
    let scene: Scene;
    let plugin: HavokPlugin;
    let shipTransform: TransformNode;
    let aggregate: PhysicsAggregate;
    let landingComputer: LandingComputer;

    beforeAll(async () => {
        havok = await createHavokForTests();
    });

    beforeEach(() => {
        // Setup a real scene with the Havok physics engine
        engine = new NullEngine();
        scene = new Scene(engine);
        plugin = new HavokPlugin(true, havok);
        scene.enablePhysics(Vector3.Zero(), plugin);

        shipTransform = new TransformNode("ship", scene);
        ensureRotationQuaternion(shipTransform);
        // A size-2 hull gives the ship the same (-1, -1, -1)..(1, 1, 1) hierarchy bounds as the fixture
        const hull = CreateBox("shipHull", { size: 2 }, scene);
        hull.parent = shipTransform;

        aggregate = new PhysicsAggregate(shipTransform, PhysicsShapeType.BOX, { mass: 1 }, scene);
        aggregate.shape.filterMembershipMask = CollisionMask.DYNAMIC_OBJECTS;

        landingComputer = new LandingComputer(aggregate, getPhysicsEngineV2(scene));
    });

    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    /**
     * @returns A landing pad backed by a real transform node at (0, 10, 0) with identity rotation.
     */
    function createLandingPad(): ILandingPad {
        const padTransform = new TransformNode("landingPad", scene);
        ensureRotationQuaternion(padTransform);
        padTransform.position.set(0, 10, 0);
        return {
            getTransform: () => padTransform,
            getBoundingRadius: () => meters(10),
            getIdentifier: () => "landingPad",
            getPadSize: () => LandingPadSize.SMALL,
            getPadHeight: () => meters(2),
        };
    }

    it("should initialize with null target", () => {
        expect(landingComputer.getTarget()).toBeNull();
    });

    it("should set landing pad target", () => {
        const landingPad = createLandingPad();

        landingComputer.setTarget({
            kind: "landing_pad",
            landingPad,
        });

        expect(landingComputer.getTarget()).not.toBeNull();
        expect(landingComputer.getTarget()?.kind).toBe("landing_pad");
    });

    it("should set celestial body target", () => {
        const celestialBody = new TransformNode("celestialBody", scene);
        celestialBody.position.set(0, 100, 0);

        landingComputer.setTarget({
            kind: "celestial_body",
            celestialBody,
        });

        expect(landingComputer.getTarget()).not.toBeNull();
        expect(landingComputer.getTarget()?.kind).toBe("celestial_body");
    });

    it("should return IDLE status when no target", () => {
        const status = landingComputer.update(seconds(0.016));
        expect(status).toBe(LandingComputerStatusBit.IDLE);
    });

    it("should timeout after max seconds", () => {
        const landingPad = createLandingPad();

        landingComputer.setTarget({
            kind: "landing_pad",
            landingPad,
        });

        // Simulate passage of time beyond timeout
        const status = landingComputer.update(seconds(91));
        expect(status).toBe(LandingComputerStatusBit.TIMEOUT);
        expect(landingComputer.getTarget()).toBeNull();
    });

    it("should report progress during normal operation", () => {
        const landingPad = createLandingPad();

        landingComputer.setTarget({
            kind: "landing_pad",
            landingPad,
        });

        const status = landingComputer.update(seconds(0.016));
        expect(status).toBe(LandingComputerStatusBit.PROGRESS);
    });

    it("should run liftoff without a landing target", () => {
        landingComputer.liftOff();

        expect(landingComputer.getTarget()).toBeNull();
        expect(landingComputer.isActive()).toBe(true);

        const status = landingComputer.update(seconds(0.016));
        expect(status).toBe(LandingComputerStatusBit.PROGRESS);
    });

    it("plans a finite surface landing when the ship is upside down", () => {
        Quaternion.RotationAxisToRef(Vector3.RightReadOnly, Math.PI, ensureRotationQuaternion(shipTransform));
        shipTransform.position.set(0, 100, 0);
        shipTransform.computeWorldMatrix(true);
        aggregate.body.disablePreStep = false;
        plugin.executeStep(0.016, [aggregate.body]);
        aggregate.body.disablePreStep = true;

        const floor = CreateBox("surface", { width: 100, height: 2, depth: 100 }, scene);
        floor.position.y = -1;
        floor.computeWorldMatrix(true);
        const ground = new PhysicsAggregate(floor, PhysicsShapeType.BOX, { mass: 0 }, scene);
        ground.shape.filterMembershipMask = CollisionMask.ENVIRONMENT;

        const celestialBody = new TransformNode("celestialBody", scene);
        celestialBody.position.set(0, -100, 0);
        landingComputer.setTarget({ kind: "celestial_body", celestialBody });

        for (let step = 0; step < 60; step++) {
            expect(landingComputer.update(seconds(0.016))).toBe(LandingComputerStatusBit.PROGRESS);
            plugin.executeStep(0.016, [aggregate.body]);
        }
        shipTransform.computeWorldMatrix(true);
        expect(aggregate.body.getAngularVelocity().length()).toBeGreaterThan(0.001);
        expect(shipTransform.up.y).toBeGreaterThan(-1);
        expect(shipTransform.absoluteRotationQuaternion.asArray().every(Number.isFinite)).toBe(true);
        expect(aggregate.body.getLinearVelocity().y).toBeLessThan(0);
    });

    it("should timeout liftoff without a landing target", () => {
        landingComputer.liftOff();

        const status = landingComputer.update(seconds(91));
        expect(status).toBe(LandingComputerStatusBit.TIMEOUT);
        expect(landingComputer.getTarget()).toBeNull();
        expect(landingComputer.isActive()).toBe(false);
    });
});
