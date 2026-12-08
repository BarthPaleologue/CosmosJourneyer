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
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createHavokForTests } from "@/frontend/helpers/havokTest";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";

import { Vehicle } from "./vehicle";
import { VehicleControls } from "./vehicleControls";
import { VehicleInputs } from "./vehicleControlsInputs";

describe("VehicleControls", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    let havok: HavokPhysicsWithBindings;

    beforeAll(async () => {
        havok = await createHavokForTests();
        scene.enablePhysics(Vector3.Zero(), new HavokPlugin(true, havok));
    });

    afterAll(() => {
        scene.dispose();
        engine.dispose();
    });

    it("releases input subscriptions with the scene while preserving live controls", () => {
        const disposedScene = new Scene(engine);
        const disposedControls = new VehicleControls(disposedScene);
        expect(disposedControls.getActiveCamera().uniqueId).toBe(disposedControls.thirdPersonCamera.uniqueId);
        disposedScene.dispose();

        const liveScene = new Scene(engine);
        const liveControls = new VehicleControls(liveScene);
        expect(liveControls.getActiveCamera().uniqueId).toBe(liveControls.thirdPersonCamera.uniqueId);
        VehicleInputs.setEnabled(true);
        try {
            window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyB" }));
            window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyB" }));
            expect(disposedControls.getActiveCamera().uniqueId).toBe(disposedControls.thirdPersonCamera.uniqueId);
            expect(liveControls.getActiveCamera().uniqueId).toBe(liveControls.firstPersonCamera.uniqueId);
        } finally {
            VehicleInputs.setEnabled(false);
            liveScene.dispose();
        }
    });

    it("detaches the first person camera before releasing the vehicle", () => {
        const vehicleMesh = MeshBuilder.CreateBox("vehicle", {}, scene);
        vehicleMesh.computeWorldMatrix(true);
        const frame = new PhysicsAggregate(vehicleMesh, PhysicsShapeType.BOX, { mass: 1 }, scene);
        const vehicle = new Vehicle("testVehicle", frame, [], [], [], [vehicleMesh]);
        const vehicleControls = new VehicleControls(scene);

        vehicleControls.setVehicle(vehicle);
        expect(vehicleControls.firstPersonCamera.parent).toBe(vehicleMesh);

        vehicleControls.setVehicle(null);

        expect(vehicleControls.firstPersonCamera.parent).toBeNull();
        vehicleMesh.dispose();
    });

    it("aligns the camera to successive up directions without refreshing matrices", () => {
        const controls = new VehicleControls(scene);
        const transform = controls.thirdPersonCamera.parent;
        if (!(transform instanceof TransformNode)) {
            throw new Error("Expected a camera transform");
        }
        const rotation = Quaternion.RotationAxisToRef(Vector3.UpReadOnly, 0.7, ensureRotationQuaternion(transform));
        transform.computeWorldMatrix(true);

        controls.setUpDirection(Vector3.RightReadOnly);
        controls.setUpDirection(Vector3.DownReadOnly);
        transform.computeWorldMatrix(true);

        expect(transform.rotationQuaternion).toBe(rotation);
        expect(transform.up.equalsWithEpsilon(Vector3.DownReadOnly, 1e-6)).toBe(true);
        expect(rotation.asArray().every(Number.isFinite)).toBe(true);
    });
});
