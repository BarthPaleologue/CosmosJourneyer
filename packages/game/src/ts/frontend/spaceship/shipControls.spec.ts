//  This file is part of Cosmos Journeyer
//
//  Copyright (C) 2024 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>
//
//  This program is free software: you can redistribute it and/or modify
//  it under the terms of the GNU Affero General Public License as published by
//  the Free Software Foundation, either version 3 of the License, or
//  (at your option) any later version.
//
//  This program is distributed in the hope that it will be useful,
//  but WITHOUT ANY WARRANTY; without even the implied warranty of
//  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
//  GNU Affero General Public License for more details.
//
//  You should have received a copy of the GNU Affero General Public License
//  along with this program.  If not, see <https://www.gnu.org/licenses/>.

import "@babylonjs/core/Physics/physicsEngineComponent";

import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Axis } from "@babylonjs/core/Maths/math.axis";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType, PhysicsPrestepType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { meters, seconds } from "@cosmos-journeyer/physics";
import { createInstance } from "i18next";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createTestRenderingAssets } from "@/frontend/test/renderingAssets";

import { getPhysicsEngineV2 } from "@/utils/physicsEngineV2";

import { Settings } from "@/settings";

import { SoundPlayerMock } from "../audio/soundPlayer";
import { TtsMock } from "../audio/tts";
import { FloatingOriginSystem } from "../helpers/floatingOriginSystem";
import { createHavokForTests } from "../helpers/havokTest";
import { ensureRotationQuaternion, resetRotationQuaternion } from "../helpers/transform";
import { NotificationManagerMock } from "../ui/notificationManager";
import { LandingPadProvider, LandingPadSize } from "../universe/orbitalFacility/landingPadProvider";
import type { ILandingPad } from "../universe/orbitalFacility/landingPadProvider";
import type { LandableFacility } from "../universe/systemObject";
import { ShipControls } from "./shipControls";
import { Spaceship } from "./spaceship";

const i18n = createInstance();
void i18n.init({ lng: "en-US", resources: {} });
const t = i18n.getFixedT("en-US");

describe("ShipControls camera transforms", () => {
    const engine = new NullEngine();
    let scene: Scene;
    let controls: ShipControls;
    let plugin: HavokPlugin;
    let havok: HavokPhysicsWithBindings;

    beforeAll(async () => {
        havok = await createHavokForTests();
    });

    beforeEach(async () => {
        scene = new Scene(engine);
        plugin = new HavokPlugin(true, havok);
        scene.enablePhysics(Vector3.Zero(), plugin);
        const soundPlayer = new SoundPlayerMock();
        const ship = await Spaceship.CreateDefault(
            scene,
            createTestRenderingAssets(scene),
            soundPlayer,
            getPhysicsEngineV2(scene),
        );
        controls = new ShipControls(ship, scene, soundPlayer, new TtsMock(), new NotificationManagerMock(), t);
    });

    afterAll(() => {
        engine.dispose();
    });

    afterEach(() => {
        controls.dispose(new SoundPlayerMock());
        scene.dispose();
    });

    for (const synchronize of ["update", "syncCameraTransform"] as const) {
        it.each([false, true])(`${synchronize} copies the world position (parented: %s)`, (parented) => {
            const ship = controls.getSpaceship().getTransform();
            if (parented) {
                const parent = new TransformNode("parent", scene);
                parent.position.set(1000, 2000, 3000);
                Quaternion.RotationYawPitchRollToRef(0.4, 0.2, 0.1, ensureRotationQuaternion(parent));
                parent.computeWorldMatrix(true);
                ship.parent = parent;
            }
            ship.position.set(200000, 20, 30);
            const rig = controls.thirdPersonCameraTransform;
            const ownedPosition = rig.position;
            ship.computeWorldMatrix(true);
            const expectedPosition = ship.getAbsolutePosition().clone();

            controls[synchronize](seconds(0));

            expect(rig.position.asArray()).toEqual(expectedPosition.asArray());
            expect(rig.position).toBe(ownedPosition);
            expect(rig.position).not.toBe(ship.position);
            expect(rig.position).not.toBe(ship.getAbsolutePosition());
        });

        it(`${synchronize} prevents camera movement from modifying the ship position`, () => {
            const ship = controls.getSpaceship().getTransform();
            ship.position.set(200000, 20, 30);
            ship.computeWorldMatrix(true);
            controls[synchronize](seconds(0));

            controls.thirdPersonCameraTransform.setAbsolutePosition(new Vector3(-400000, 0, 0));

            expect(ship.position.asArray()).toEqual([200000, 20, 30]);
            expect(ship.getAbsolutePosition().asArray()).toEqual([200000, 20, 30]);
        });

        it(`${synchronize} keeps ship matrices valid when the camera rig is refreshed`, () => {
            const ship = controls.getSpaceship().getTransform();
            controls[synchronize](seconds(0));
            ship.computeWorldMatrix(true);
            ship.position.set(200000, 20, 30);
            scene.incrementRenderId();

            controls.thirdPersonCameraTransform.computeWorldMatrix(true);

            expect(ship.getAbsolutePosition().asArray()).toEqual([200000, 20, 30]);
            expect(ship.getWorldMatrix().getTranslation().asArray()).toEqual([200000, 20, 30]);
        });

        it(`${synchronize} follows Havok teleports and rebases across motion type changes`, () => {
            const ship = controls.getSpaceship().getTransform();
            const body = controls.getSpaceship().aggregate.body;
            body.disablePreStep = false;
            const nativeTransform = new TransformNode("nativeBodyProbe", scene);
            const origin = new FloatingOriginSystem(scene, 100000);
            try {
                expect(body.getPrestepType()).toBe(PhysicsPrestepType.TELEPORT);
                for (const motionType of [PhysicsMotionType.ANIMATED, PhysicsMotionType.DYNAMIC]) {
                    body.setMotionType(motionType);
                    ship.setAbsolutePosition(new Vector3(200000, 20, 30));
                    plugin.executeStep(1 / 60, [body]);
                    ship.computeWorldMatrix(true);
                    controls[synchronize](seconds(0));
                    controls.thirdPersonCameraTransform.computeWorldMatrix(true);
                    controls.thirdPersonCamera.getViewMatrix(true);
                    const cameraPosition = controls.thirdPersonCamera.globalPosition.clone();
                    const expectedPosition = ship.position.subtract(cameraPosition);

                    origin.update(cameraPosition);
                    plugin.executeStep(1 / 60, [body]);
                    ship.computeWorldMatrix(true);
                    controls[synchronize](seconds(0));
                    controls.thirdPersonCameraTransform.computeWorldMatrix(true);
                    controls.thirdPersonCamera.getViewMatrix(true);

                    expect(ship.position.equalsWithEpsilon(expectedPosition, 0.1)).toBe(true);
                    plugin.syncTransform(body, nativeTransform);
                    expect(nativeTransform.position.equalsWithEpsilon(expectedPosition, 0.1)).toBe(true);
                    expect(controls.thirdPersonCamera.globalPosition.length()).toBeLessThan(0.1);
                    expect(body.disablePreStep).toBe(false);
                    expect(body.disableSync).toBe(false);
                }
            } finally {
                nativeTransform.dispose();
            }
        });

        it(`${synchronize} preserves ship and camera separation through successive rebases`, () => {
            const ship = controls.getSpaceship().getTransform();
            const origin = new FloatingOriginSystem(scene, 100000);
            const rig = controls.thirdPersonCameraTransform;
            for (const destination of [new Vector3(200000, 30, 40), new Vector3(-400000, 50, 60)]) {
                ship.setAbsolutePosition(destination);
                ship.computeWorldMatrix(true);
                controls[synchronize](seconds(0));
                rig.computeWorldMatrix(true);
                controls.thirdPersonCamera.getViewMatrix(true);
                const cameraPosition = controls.thirdPersonCamera.globalPosition.clone();
                const separation = cameraPosition.subtract(destination);

                origin.update(cameraPosition);
                controls.thirdPersonCamera.getViewMatrix(true);

                expect(ship.getAbsolutePosition().equalsWithEpsilon(separation.negate(), 0.1)).toBe(true);
                expect(rig.getAbsolutePosition().equalsWithEpsilon(ship.getAbsolutePosition(), 0.1)).toBe(true);
                expect(ship.getWorldMatrix().getTranslation().equalsWithEpsilon(ship.position, 0.1)).toBe(true);
                expect(controls.thirdPersonCamera.globalPosition.length()).toBeLessThan(0.1);
            }
        });
    }

    it("synchronizes the third-person rig after a landing pad advances", () => {
        const ship = controls.getSpaceship().getTransform();
        const station = new TransformNode("station", scene);
        ensureRotationQuaternion(station);
        const bay = new TransformNode("bay", scene);
        bay.parent = station;
        bay.position.set(500, 0, 0);
        ensureRotationQuaternion(bay);
        bay.computeWorldMatrix(true);
        ship.parent = bay;
        ship.position.set(500, 10, 0);
        ship.computeWorldMatrix(true);
        controls.syncCameraTransform();

        const angularSpeed = 0.0443;
        for (const deltaSeconds of [1 / 60, 1 / 50, 1 / 144, 1 / 30]) {
            controls.update(seconds(deltaSeconds));
            const rigBeforePadAdvance = controls.thirdPersonCameraTransform.getAbsolutePosition().clone();
            bay.rotate(Axis.Y, angularSpeed * deltaSeconds);
            ship.computeWorldMatrix(true);

            expect(Vector3.Distance(rigBeforePadAdvance, ship.getAbsolutePosition())).toBeGreaterThan(0.1);

            controls.syncThirdPersonCameraPosition();

            expect(controls.thirdPersonCameraTransform.getAbsolutePosition().asArray()).toEqual(
                ship.getAbsolutePosition().asArray(),
            );
            expect(Vector3.Distance(controls.thirdPersonCamera.globalPosition, ship.getAbsolutePosition())).toBeCloseTo(
                controls.thirdPersonCamera.radius,
                4,
            );
        }
    });

    it("preserves world-space rotation smoothing in the early camera update", () => {
        const ship = controls.getSpaceship().getTransform();
        controls.syncCameraTransform();
        const previousRigRotation = controls.thirdPersonCameraTransform.rotationQuaternion?.clone();
        if (previousRigRotation === undefined) {
            throw new Error("Third-person rig has no rotation quaternion");
        }

        const deltaSeconds = 1 / 60;
        const rotationHalfLife = 0.3;
        Quaternion.RotationAxisToRef(Vector3.Up(), 0.4, ensureRotationQuaternion(ship));
        ship.computeWorldMatrix(true);
        const targetRotation = ship.absoluteRotationQuaternion.clone();
        const expectedRotation = Quaternion.Slerp(
            targetRotation,
            previousRigRotation,
            2 ** (-deltaSeconds / rotationHalfLife),
        );

        controls.update(seconds(deltaSeconds));

        const actualRotation = controls.thirdPersonCameraTransform.rotationQuaternion;
        if (actualRotation === null) {
            throw new Error("Third-person rig has no rotation quaternion");
        }
        expect(Math.abs(Quaternion.Dot(actualRotation, expectedRotation))).toBeCloseTo(1, 9);
        expect(Math.abs(Quaternion.Dot(actualRotation, targetRotation))).toBeLessThan(0.999);
    });

    it("does not advance rotation smoothing during late position synchronization", () => {
        const ship = controls.getSpaceship().getTransform();
        const pad = new TransformNode("pad", scene);
        pad.position.set(500, 0, 0);
        ensureRotationQuaternion(pad);
        pad.computeWorldMatrix(true);
        ship.parent = pad;
        ship.position.set(0, 10, 0);
        resetRotationQuaternion(ship);
        ship.computeWorldMatrix(true);
        controls.syncCameraTransform();
        controls.update(seconds(1 / 60));

        const rigRotationAfterUpdate = controls.thirdPersonCameraTransform.rotationQuaternion?.clone();
        if (rigRotationAfterUpdate === undefined) {
            throw new Error("Third-person rig has no rotation quaternion");
        }

        pad.rotate(Axis.Y, 0.2);
        Quaternion.RotationAxisToRef(Vector3.Up(), 0.4, ensureRotationQuaternion(ship));
        ship.computeWorldMatrix(true);

        controls.syncThirdPersonCameraPosition();

        const rigRotationAfterSync = controls.thirdPersonCameraTransform.rotationQuaternion;
        if (rigRotationAfterSync === null) {
            throw new Error("Third-person rig has no rotation quaternion");
        }
        expect(rigRotationAfterSync.asArray()).toEqual(rigRotationAfterUpdate.asArray());
    });

    it("does not advance FOV or camera preset animations during late position synchronization", () => {
        controls.thirdPersonCamera.alpha = 0;
        controls.thirdPersonCamera.beta = 0.1;
        controls.thirdPersonCamera.radius = 10;
        controls.thirdPersonCamera.fov = 0.5;
        controls.reset();
        const alphaBeforeUpdate = controls.thirdPersonCamera.alpha;

        controls.update(seconds(0.5));

        const alphaAfterUpdate = controls.thirdPersonCamera.alpha;
        const betaAfterUpdate = controls.thirdPersonCamera.beta;
        const radiusAfterUpdate = controls.thirdPersonCamera.radius;
        const fovAfterUpdate = controls.thirdPersonCamera.fov;
        expect(alphaAfterUpdate).not.toBe(alphaBeforeUpdate);
        expect(fovAfterUpdate).not.toBe(0.5);

        controls.syncThirdPersonCameraPosition();

        expect(controls.thirdPersonCamera.alpha).toBe(alphaAfterUpdate);
        expect(controls.thirdPersonCamera.beta).toBe(betaAfterUpdate);
        expect(controls.thirdPersonCamera.radius).toBe(radiusAfterUpdate);
        expect(controls.thirdPersonCamera.fov).toBe(fovAfterUpdate);
    });

    it("keeps a parented ship coherent with its camera through floating-origin rebasing", () => {
        const ship = controls.getSpaceship().getTransform();
        const pad = new TransformNode("pad", scene);
        pad.position.set(500, 0, 0);
        ensureRotationQuaternion(pad);
        pad.computeWorldMatrix(true);
        ship.parent = pad;
        ship.position.set(0, 10, 0);
        ship.computeWorldMatrix(true);

        controls.syncCameraTransform();
        controls.update(seconds(1 / 60));
        controls.thirdPersonCamera.getViewMatrix(true);
        const cameraPosition = controls.thirdPersonCamera.globalPosition.clone();
        expect(Vector3.Distance(cameraPosition, ship.getAbsolutePosition())).toBeCloseTo(
            controls.thirdPersonCamera.radius,
            4,
        );

        const floatingOrigin = new FloatingOriginSystem(scene, 1);
        floatingOrigin.update(cameraPosition);
        controls.syncThirdPersonCameraPosition();

        expect(controls.thirdPersonCameraTransform.getAbsolutePosition().asArray()).toEqual(
            ship.getAbsolutePosition().asArray(),
        );
        expect(controls.thirdPersonCamera.globalPosition.length()).toBeLessThan(0.1);
    });

    it("synchronizes after a large single-frame displacement triggers a floating-origin rebase", () => {
        const ship = controls.getSpaceship().getTransform();
        const floatingOrigin = new FloatingOriginSystem(scene, Settings.FLOATING_ORIGIN_THRESHOLD);
        controls.syncCameraTransform();
        controls.update(seconds(1 / 60));

        const destination = new Vector3(Settings.FLOATING_ORIGIN_THRESHOLD * 2, 0, 0);
        ship.setAbsolutePosition(destination);
        ship.computeWorldMatrix(true);
        controls.update(seconds(1 / 60));
        controls.thirdPersonCamera.getViewMatrix(true);
        const cameraPosition = controls.thirdPersonCamera.globalPosition.clone();
        expect(Vector3.Distance(cameraPosition, destination)).toBeCloseTo(controls.thirdPersonCamera.radius, 4);
        expect(cameraPosition.length()).toBeGreaterThan(Settings.FLOATING_ORIGIN_THRESHOLD);

        floatingOrigin.update(cameraPosition);
        controls.syncThirdPersonCameraPosition();

        expect(controls.thirdPersonCameraTransform.getAbsolutePosition().asArray()).toEqual(
            ship.getAbsolutePosition().asArray(),
        );
        expect(controls.thirdPersonCamera.globalPosition.length()).toBeLessThan(0.1);
    });

    it("synchronizes the camera across landing and take-off reparenting", () => {
        const ship = controls.getSpaceship().getTransform();
        const pad = new TransformNode("pad", scene);
        pad.position.set(500, 0, 0);
        ensureRotationQuaternion(pad);
        pad.computeWorldMatrix(true);

        ship.parent = pad;
        ship.position.set(0, 10, 0);
        ship.computeWorldMatrix(true);
        controls.syncCameraTransform();
        controls.syncThirdPersonCameraPosition();
        expect(controls.thirdPersonCameraTransform.getAbsolutePosition().asArray()).toEqual(
            ship.getAbsolutePosition().asArray(),
        );

        ship.setParent(null);
        ship.setAbsolutePosition(pad.getAbsolutePosition().add(new Vector3(0, 20, 0)));
        controls.syncCameraTransform();
        controls.syncThirdPersonCameraPosition();
        expect(controls.thirdPersonCameraTransform.getAbsolutePosition().asArray()).toEqual(
            ship.getAbsolutePosition().asArray(),
        );
    });
    /**
     * @param id Facility identifier.
     * @returns A facility with one reservable pad.
     */
    function createFacility(id: string): LandableFacility {
        const transform = new TransformNode(id, scene);
        const pad: ILandingPad = {
            getTransform: () => transform,
            getBoundingRadius: () => meters(10),
            getIdentifier: () => "A",
            getPadSize: () => LandingPadSize.SMALL,
            getPadHeight: () => meters(1),
        };
        const provider = new LandingPadProvider([pad]);
        return {
            id,
            name: id,
            getTransform: () => transform,
            getBoundingRadius: () => meters(100),
            getLandingPadProvider: () => provider,
        };
    }

    it("reserves a module pad once and releases it at its owning facility after the closest facility changes", () => {
        const ship = controls.getSpaceship();
        const facility = createFacility("module-station");
        const other = createFacility("other-station");
        controls.setClosestLandableFacility(facility);
        controls.requestLanding();
        const pad = ship.getTargetLandingPad();
        expect(pad).not.toBeNull();
        expect(facility.getLandingPadProvider().getAvailableLandingPads()).toHaveLength(0);
        expect(controls.getLandingFacility()).toBe(facility);
        controls.setClosestLandableFacility(other);
        controls.requestLanding();
        expect(ship.getTargetLandingPad()).toBe(pad);
        expect(other.getLandingPadProvider().getAvailableLandingPads()).toHaveLength(1);
        expect(controls.getLandingFacility()).toBe(facility);

        controls.takeOff();

        expect(ship.getTargetLandingPad()).toBeNull();
        expect(controls.getLandingFacility()).toBeNull();
        expect(facility.getLandingPadProvider().getAvailableLandingPads()).toHaveLength(1);
        expect(other.getLandingPadProvider().getLandingPads()).toHaveLength(1);
    });

    it("keeps a rejected landing request free of reservation state", () => {
        const facility = createFacility("full-station");
        facility.getLandingPadProvider().handleLandingRequest({ minimumPadSize: LandingPadSize.SMALL });
        controls.setClosestLandableFacility(facility);

        controls.requestLanding();

        expect(controls.getSpaceship().getTargetLandingPad()).toBeNull();
        expect(controls.getLandingFacility()).toBeNull();
    });

    it("releases a restored module reservation when the controls are reset", () => {
        const facility = createFacility("module-station");
        const provider = facility.getLandingPadProvider();
        const pad = provider.handleLandingRequest({ minimumPadSize: LandingPadSize.SMALL });
        if (pad === null) {
            throw new Error("Fixture needs an available pad");
        }
        controls.spawnOnPad(facility, pad);
        expect(controls.getLandingFacility()).toBe(facility);
        expect(controls.getSpaceship().getTargetLandingPad()).toBe(pad);

        controls.reset();

        expect(controls.getLandingFacility()).toBeNull();
        expect(provider.getAvailableLandingPads()).toEqual([pad]);
    });

    it("releases the reserved pad when the ship cancels landing internally", () => {
        const ship = controls.getSpaceship();
        const facility = createFacility("module-station");
        controls.setClosestLandableFacility(facility);
        controls.requestLanding();
        expect(facility.getLandingPadProvider().getAvailableLandingPads()).toHaveLength(0);

        ship.cancelLanding();

        expect(ship.getTargetLandingPad()).toBeNull();
        expect(controls.getLandingFacility()).toBeNull();
        expect(facility.getLandingPadProvider().getAvailableLandingPads()).toHaveLength(1);
    });
});
