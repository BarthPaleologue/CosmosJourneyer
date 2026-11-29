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

import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsConstraintAxis } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import type { Physics6DoFConstraint } from "@babylonjs/core/Physics/v2/physicsConstraint";
import {
    degreesToRadians,
    EarthG,
    kmhToMetersPerSecond,
    meters,
    metersPerSecond,
    newtonMeters,
    perMeter,
    radians,
    seconds,
} from "@cosmos-journeyer/physics";
import type {
    Meters,
    MetersPerSecond,
    MetersPerSecondSquared,
    NewtonMeters,
    Radians,
    RadiansPerSecond,
    Seconds,
} from "@cosmos-journeyer/physics";

import { clamp, lerp, lerpSmooth } from "@/utils/math";

import { getBoundingRadius } from "../helpers/boundingRadius";
import type { Door } from "./door";
import { deriveSteeringGeometry, getWheelSteeringAngle, computeSpeedLimitedCurvature } from "./steeringGeometry";
import type { SteeringGeometry } from "./steeringGeometry";
import type { Wheel } from "./wheel";

const SteeringMotorMaxForce = 10_000;

export type SteeringMode = "counterPhase" | "inPhase";

export type VehicleOptions = {
    /** Initial tuning budget in m/s², independent of the local gravity system. */
    readonly maxLateralAcceleration: MetersPerSecondSquared;
    /** Explicit turning reference for layouts with incompatible fixed axles. */
    readonly steeringReferenceZ: Meters;
    /** Torque in N·m on powered wheels when throttle is released; zero means freewheel. */
    readonly engineBrakeTorque: NewtonMeters;
};

export type VehicleSteeringOptions = {
    /** Ground-plane speed in m/s; omit to use the magnitude of the 3D velocity. */
    readonly horizontalSpeed: MetersPerSecond;
};

export type FixedVehiclePart = {
    readonly aggregate: PhysicsAggregate;
    readonly constraint: Physics6DoFConstraint;
    readonly mesh: AbstractMesh;
};

export class Vehicle {
    readonly name: string;

    readonly frame: PhysicsAggregate;

    readonly doors: ReadonlyArray<Door>;

    readonly wheels: ReadonlyArray<Wheel>;

    private readonly fixedParts: ReadonlyArray<FixedVehiclePart>;

    private steeringMode: SteeringMode = "counterPhase";

    readonly steeringGeometry: SteeringGeometry | undefined;
    readonly maxLateralAcceleration: MetersPerSecondSquared;

    readonly engineBrakeTorque: NewtonMeters;

    private targetLongitudinalSpeed: MetersPerSecond | undefined;
    private steeringCommandAngle = radians(0);

    readonly maxSpeed = {
        forward: kmhToMetersPerSecond(40),
        forwardBoost: kmhToMetersPerSecond(80),
        reverse: kmhToMetersPerSecond(20),
    } as const;

    readonly mechanicalSteeringAngleLimit = degreesToRadians(45);
    readonly legacyHighSpeedSteeringAngleLimit = degreesToRadians(7);

    private boostEnabled = false;

    readonly allMeshes: ReadonlyArray<AbstractMesh>;

    private readonly boundingRadius: Meters;

    constructor(
        name: string,
        frame: PhysicsAggregate,
        doors: ReadonlyArray<Door>,
        wheels: ReadonlyArray<Wheel>,
        fixedParts: ReadonlyArray<FixedVehiclePart>,
        allMeshes: ReadonlyArray<AbstractMesh>,
        options?: Partial<VehicleOptions>,
    ) {
        this.name = name;
        this.frame = frame;
        this.doors = [...doors];
        this.wheels = [...wheels];
        this.fixedParts = [...fixedParts];
        this.allMeshes = [...allMeshes];

        this.engineBrakeTorque = options?.engineBrakeTorque ?? newtonMeters(0);
        this.maxLateralAcceleration = options?.maxLateralAcceleration ?? EarthG;
        const wheelGeometry = this.wheels.map((wheel) => ({
            position: { x: meters(wheel.frameLocalPosition.x), z: meters(wheel.frameLocalPosition.z) },
            steerable: wheel.steering !== null,
        }));
        this.steeringGeometry = deriveSteeringGeometry(wheelGeometry, this.mechanicalSteeringAngleLimit, {
            steeringReferenceZOverride: options?.steeringReferenceZ,
        });
        if (
            import.meta.env.DEV &&
            this.steeringGeometry === undefined &&
            this.wheels.some((wheel) => wheel.steering !== null)
        ) {
            console.warn(
                `Vehicle "${name}" has no usable steering reference; using legacy steering. Multiple fixed axles require an explicit steeringReferenceZ approximation.`,
            );
        }

        this.boundingRadius = getBoundingRadius(this.getTransform());
    }

    getSteeringMode(): SteeringMode {
        return this.steeringMode;
    }

    setSteeringMode(mode: SteeringMode): void {
        if (mode === this.steeringMode) {
            return;
        }
        this.steeringMode = mode;
        // A command in one mode cannot be carried into a different wheel motion.
        this.setTargetSteeringAngle(radians(0));
    }

    /**
     * Pass ground-plane speed when available; other callers retain the 3D speed fallback.
     * @param requestedSteeringAngle Requested steering angle in radians.
     * @param options Optional horizontal speed used for the speed-based steering limit.
     */
    setTargetSteeringAngle(requestedSteeringAngle: Radians, options?: Partial<VehicleSteeringOptions>): void {
        const speed = metersPerSecond(
            Math.abs(options?.horizontalSpeed ?? this.frame.body.getLinearVelocity().length()),
        );
        const geometry = this.steeringMode === "counterPhase" ? this.steeringGeometry : undefined;
        let curvature = perMeter(0);
        if (geometry !== undefined) {
            curvature = computeSpeedLimitedCurvature(
                requestedSteeringAngle,
                geometry.referenceLeverArm,
                speed,
                this.maxLateralAcceleration,
                this.mechanicalSteeringAngleLimit,
            );
            curvature = perMeter(
                clamp(
                    curvature,
                    geometry.mechanicalCurvatureLimits.minCurvature,
                    geometry.mechanicalCurvatureLimits.maxCurvature,
                ),
            );
            // Store the applied virtual angle so keyboard integration cannot wind up.
            this.steeringCommandAngle = radians(Math.atan(curvature * geometry.referenceLeverArm));
        } else {
            const maxSteeringAngle = lerp(
                this.legacyHighSpeedSteeringAngleLimit,
                this.mechanicalSteeringAngleLimit,
                2 ** ((0 - speed) / kmhToMetersPerSecond(10)),
            );
            this.steeringCommandAngle = radians(clamp(requestedSteeringAngle, 0 - maxSteeringAngle, maxSteeringAngle));
        }
        for (const wheel of this.wheels) {
            const steering = wheel.steering;
            if (steering === null) {
                continue;
            }

            const wheelSteeringAngle =
                geometry !== undefined
                    ? getWheelSteeringAngle(
                          curvature,
                          meters(wheel.frameLocalPosition.z - geometry.steeringReferenceZ),
                          this.mechanicalSteeringAngleLimit,
                          meters(wheel.frameLocalPosition.x),
                      )
                    : radians(
                          this.steeringCommandAngle *
                              (this.steeringMode === "counterPhase" && steering.position === "rear" ? -1 : 1),
                      );
            steering.constraint.setAxisMotorMaxForce(PhysicsConstraintAxis.ANGULAR_Y, SteeringMotorMaxForce);
            steering.constraint.setAxisMotorTarget(PhysicsConstraintAxis.ANGULAR_Y, wheelSteeringAngle);
        }
    }

    setTargetSpeed(speed: MetersPerSecond): void {
        const speedUpperBound = this.boostEnabled ? this.maxSpeed.forwardBoost : this.maxSpeed.forward;
        this.targetLongitudinalSpeed = metersPerSecond(clamp(speed, 0 - this.maxSpeed.reverse, speedUpperBound));
        this.setDriveMotorTargets(this.targetLongitudinalSpeed, newtonMeters(this.boostEnabled ? 15_000 : 5_000));
    }

    private setDriveMotorTargets(speed: MetersPerSecond, torque: NewtonMeters): void {
        for (const wheel of this.wheels) {
            if (wheel.motor === null) {
                continue;
            }
            wheel.motor.setAxisMotorMaxForce(PhysicsConstraintAxis.ANGULAR_X, torque);
            wheel.motor.setAxisMotorTarget(PhysicsConstraintAxis.ANGULAR_X, speed / wheel.radius);
        }
    }

    accelerate(acceleration: MetersPerSecondSquared, deltaSeconds: Seconds): void {
        if (acceleration === 0) {
            this.releaseThrottle();
            return;
        }
        if (this.targetLongitudinalSpeed === undefined) {
            // Resume from actual longitudinal motion rather than a stale command or zero.
            const forward = this.getTransform().getDirection(Vector3.Forward());
            this.targetLongitudinalSpeed = metersPerSecond(Vector3.Dot(this.frame.body.getLinearVelocity(), forward));
        }
        this.setTargetSpeed(metersPerSecond(this.targetLongitudinalSpeed + acceleration * deltaSeconds));
    }

    releaseThrottle(): void {
        this.targetLongitudinalSpeed = undefined;
        this.setDriveMotorTargets(metersPerSecond(0), this.engineBrakeTorque);
    }

    brake(): void {
        this.targetLongitudinalSpeed = undefined;
        this.setDriveMotorTargets(metersPerSecond(0), newtonMeters(20_000));
    }

    turn(steeringRate: RadiansPerSecond, deltaSeconds: Seconds, options?: Partial<VehicleSteeringOptions>): void {
        const angle = radians(
            steeringRate === 0
                ? lerpSmooth(this.steeringCommandAngle, 0, seconds(0.225), deltaSeconds)
                : this.steeringCommandAngle + steeringRate * deltaSeconds,
        );
        this.setTargetSteeringAngle(angle, options);
    }

    setBoostEnabled(enabled: boolean): void {
        this.boostEnabled = enabled;
    }

    getTransform(): TransformNode {
        return this.frame.transformNode;
    }

    getBoundingRadius(): Meters {
        return this.boundingRadius;
    }

    getFrameAggregate(): PhysicsAggregate {
        return this.frame;
    }

    dispose(): void {
        for (const door of this.doors) {
            door.dispose();
        }

        for (const wheel of this.wheels) {
            wheel.dispose();
        }

        for (const fixedPart of this.fixedParts) {
            fixedPart.constraint.dispose();
            fixedPart.aggregate.dispose();
            fixedPart.mesh.dispose();
        }

        this.frame.dispose();
        this.frame.transformNode.dispose();
    }
}
