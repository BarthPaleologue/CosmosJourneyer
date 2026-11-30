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

import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import {
    EarthG,
    meters,
    metersPerSecond,
    metersPerSecondSquared,
    radians,
    radiansPerSecond,
    seconds,
} from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";

import { lerp, lerpAngle, lerpSmooth, smoothstep } from "@/utils/math";

import type { Controls } from "../controls";
import { CustomAnimation } from "../helpers/animations/customAnimation";
import { easeInOutCubic } from "../helpers/animations/interpolations";
import { alignRotationToRef, quaternionFromForwardUpRH } from "../helpers/rotation";
import { getRotationQuaternion, setRotationQuaternion } from "../helpers/transform";
import { toggleDoor } from "./door";
import { thirdPersonCameraPresets } from "./thirdPersonCameraPresets";
import type { ThirdPersonCameraPreset, ThirdPersonCameraPresetNames } from "./thirdPersonCameraPresets";
import type { Vehicle } from "./vehicle";
import { VehicleInputs } from "./vehicleControlsInputs";

type VehicleButtonInput = (typeof VehicleInputs.map)["resetCamera"];

export class VehicleControls implements Controls {
    private vehicle: Vehicle | null = null;

    private readonly thirdPersonTransform: TransformNode;
    private readonly thirdPersonTargetRotation = Quaternion.Identity();
    private readonly thirdPersonCameraYOffset = 2;

    readonly thirdPersonCamera: ArcRotateCamera;
    private thirdPersonCameraAnimation: CustomAnimation<ThirdPersonCameraPreset> | null = null;

    readonly firstPersonCamera: FreeCamera;

    private activeCamera: Camera;

    constructor(scene: Scene) {
        this.thirdPersonTransform = new TransformNode("thirdPersonTransform", scene);
        this.thirdPersonCamera = new ArcRotateCamera(
            "thirdPersonCamera",
            thirdPersonCameraPresets.behindCentered.alpha,
            thirdPersonCameraPresets.behindCentered.beta,
            thirdPersonCameraPresets.behindCentered.radius,
            thirdPersonCameraPresets.behindCentered.target.clone(),
            scene,
        );
        this.thirdPersonCamera.lowerRadiusLimit = 5;
        this.thirdPersonCamera.upperRadiusLimit = 100;
        this.thirdPersonCamera.parent = this.thirdPersonTransform;

        this.firstPersonCamera = new FreeCamera("firstPersonCamera", new Vector3(0.5, 1, 2), scene);
        this.firstPersonCamera.speed = 0;
        this.firstPersonCamera.minZ = 0.2;

        this.activeCamera = this.thirdPersonCamera;

        const toggleCameraHandler = (): void => {
            if (this.activeCamera === this.firstPersonCamera) {
                this.switchToThirdPersonCamera();
            } else {
                this.switchToFirstPersonCamera();
            }
        };
        this.bindInput(VehicleInputs.map.toggleCamera, toggleCameraHandler, scene);

        const toggleDoorsHandler = (): void => {
            if (this.vehicle === null) {
                return;
            }

            for (const door of this.vehicle.doors) {
                toggleDoor(door);
            }
        };
        this.bindInput(VehicleInputs.map.toggleDoors, toggleDoorsHandler, scene);

        this.bindCameraPresetInput(VehicleInputs.map.resetCamera, "behindCentered", scene);
        this.bindCameraPresetInput(VehicleInputs.map.switchToCameraPreset1, "behindLeft", scene);
        this.bindCameraPresetInput(VehicleInputs.map.switchToCameraPreset2, "behindRight", scene);
        this.bindCameraPresetInput(VehicleInputs.map.switchToCameraPreset3, "frontLookingLeft", scene);
        this.bindCameraPresetInput(VehicleInputs.map.switchToCameraPreset4, "frontLookingRight", scene);
    }

    private bindCameraPresetInput(
        input: VehicleButtonInput,
        presetName: ThirdPersonCameraPresetNames,
        scene: Scene,
    ): void {
        const handler = (): void => {
            this.resetCamera(presetName);
        };

        this.bindInput(input, handler, scene);
    }

    private bindInput(input: VehicleButtonInput, handler: () => void, scene: Scene): void {
        input.on("complete", handler);
        scene.onDisposeObservable.addOnce(() => {
            input.off("complete", handler);
        });
    }

    private resetCamera(presetName: ThirdPersonCameraPresetNames): void {
        this.thirdPersonCameraAnimation = CustomAnimation.FromTo(
            {
                alpha: radians(this.thirdPersonCamera.alpha),
                beta: radians(this.thirdPersonCamera.beta),
                radius: meters(this.thirdPersonCamera.radius),
                target: this.thirdPersonCamera.target.clone(),
            },
            thirdPersonCameraPresets[presetName],
            (from, to, progress) => ({
                alpha: lerpAngle(from.alpha, to.alpha, progress),
                beta: lerpAngle(from.beta, to.beta, progress),
                radius: meters(lerp(from.radius, to.radius, progress)),
                target: Vector3.Lerp(from.target, to.target, progress),
            }),
            seconds(1.0),
            {
                easing: easeInOutCubic,
            },
        );
    }

    shouldLockPointer(): boolean {
        return true;
    }

    getCameras(): Array<Camera> {
        return [this.thirdPersonCamera, this.firstPersonCamera];
    }

    getActiveCamera(): Camera {
        return this.activeCamera;
    }

    switchToFirstPersonCamera(): void {
        this.activeCamera = this.firstPersonCamera;
    }

    switchToThirdPersonCamera(): void {
        this.activeCamera = this.thirdPersonCamera;
    }

    setVehicle(vehicle: Vehicle | null): void {
        this.vehicle = vehicle;
        if (vehicle === null) {
            this.firstPersonCamera.parent = null;
            return;
        }

        const vehicleTransform = vehicle.getTransform();
        this.thirdPersonTransform.position.copyFrom(
            vehicleTransform
                .getAbsolutePosition()
                .add(this.thirdPersonTransform.up.scale(this.thirdPersonCameraYOffset)),
        );
        setRotationQuaternion(
            this.thirdPersonTransform,
            quaternionFromForwardUpRH(vehicleTransform.forward, this.thirdPersonTransform.up),
        );

        this.firstPersonCamera.parent = vehicleTransform;
    }

    setUpDirection(up: Readonly<Vector3>): void {
        const rotation = getRotationQuaternion(this.thirdPersonTransform);
        alignRotationToRef(rotation, Vector3.UpReadOnly, up, rotation);
    }

    getVehicle(): Vehicle | null {
        return this.vehicle;
    }

    getTransform(): TransformNode {
        const vehicle = this.getVehicle();
        if (vehicle === null) {
            throw new Error("No vehicle assigned to controls");
        }

        return vehicle.getTransform();
    }

    update(deltaSeconds: Seconds): void {
        const vehicle = this.getVehicle();
        if (vehicle === null) {
            return;
        }

        const thirdPersonCameraTarget = this.thirdPersonTransform.position;
        const vehiclePosition = vehicle.getTransform().getAbsolutePosition();
        const targetPosition = vehiclePosition.add(this.thirdPersonTransform.up.scale(this.thirdPersonCameraYOffset));

        const translationHalfLife = seconds(0.2);

        const translationT = lerpSmooth(0, 1, translationHalfLife, deltaSeconds);
        this.thirdPersonTransform.position.copyFrom(
            Vector3.Lerp(thirdPersonCameraTarget, targetPosition, translationT),
        );

        const velocity = vehicle.getFrameAggregate().body.getLinearVelocity();
        const verticalVelocity = this.thirdPersonTransform.up.scale(
            Vector3.Dot(velocity, this.thirdPersonTransform.up),
        );
        const horizontalVelocity = velocity.subtract(verticalVelocity);
        const horizontalSpeed = metersPerSecond(horizontalVelocity.length());
        if (horizontalSpeed > 0.1) {
            const horizontalDirection = horizontalVelocity.normalizeToNew();

            const rotation = getRotationQuaternion(this.thirdPersonTransform);
            const localForward = this.thirdPersonTransform.getScene().useRightHandedSystem
                ? Vector3.RightHandedForwardReadOnly
                : Vector3.LeftHandedForwardReadOnly;
            alignRotationToRef(rotation, localForward, horizontalDirection, this.thirdPersonTargetRotation);
            const rotationHalfLife = seconds(0.1);
            const rotationT = lerpSmooth(0, 1, rotationHalfLife, deltaSeconds) * smoothstep(2, 4, horizontalSpeed);
            Quaternion.SlerpToRef(rotation, this.thirdPersonTargetRotation, rotationT, rotation);
        }

        this.thirdPersonTransform.computeWorldMatrix(true);

        if (this.thirdPersonCameraAnimation !== null) {
            this.thirdPersonCameraAnimation.update(deltaSeconds);
            const { radius, alpha, beta, target } = this.thirdPersonCameraAnimation.getCurrentValue();
            this.thirdPersonCamera.target = target;
            this.thirdPersonCamera.radius = radius;
            this.thirdPersonCamera.alpha = alpha;
            this.thirdPersonCamera.beta = beta;
            if (this.thirdPersonCameraAnimation.isFinished()) {
                this.thirdPersonCameraAnimation = null;
            }
        }

        this.getActiveCamera().getViewMatrix(true);

        const steeringRate = radiansPerSecond(VehicleInputs.map.steer.value * 1.8);
        vehicle.turn(steeringRate, deltaSeconds, { horizontalSpeed });
        vehicle.setBoostEnabled(VehicleInputs.map.boost.value > 0);

        const throttle = VehicleInputs.map.accelerate.value;
        if (VehicleInputs.map.brake.value > 0) {
            vehicle.brake();
        } else {
            const vehicleMaxAcceleration = 0.7 * EarthG;
            const vehicleAcceleration = metersPerSecondSquared(throttle * vehicleMaxAcceleration);
            vehicle.accelerate(vehicleAcceleration, deltaSeconds);
        }

        return;
    }
}
