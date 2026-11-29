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

import type { Light } from "@babylonjs/core/Lights/light";
import { Quaternion } from "@babylonjs/core/Maths/math";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh, TransformNode } from "@babylonjs/core/Meshes";
import { Observable } from "@babylonjs/core/Misc/observable";
import type { PhysicsEngineV2 } from "@babylonjs/core/Physics/v2";
import { PhysicsMotionType, PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { IPhysicsCollisionEvent } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import type { Scene } from "@babylonjs/core/scene";
import { C, meters, metersPerSecond, radians } from "@cosmos-journeyer/physics";
import type { Meters, MetersPerSecond, Seconds } from "@cosmos-journeyer/physics";
import { assertUnreachable } from "@cosmos-journeyer/typescript";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import type { SerializedComponent } from "@/backend/spaceship/serializedComponents/component";
import { getDefaultSerializedSpaceship } from "@/backend/spaceship/serializedSpaceship";
import type { SerializedSpaceship, ShipType } from "@/backend/spaceship/serializedSpaceship";

import { HyperSpaceTunnel } from "@/frontend/assets/procedural/hyperSpaceTunnel";
import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import { AudioMasks } from "@/frontend/audio/audioMasks";
import type { ISoundInstance } from "@/frontend/audio/soundInstance";
import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import type { ClusteredLightingRegion } from "@/frontend/helpers/clusteredLightingSystem";
import { translate } from "@/frontend/helpers/transform";
import type { HasBoundingSphere } from "@/frontend/universe/architecture/hasBoundingSphere";
import type { CelestialBody } from "@/frontend/universe/architecture/orbitalObject";
import type { Transformable } from "@/frontend/universe/architecture/transformable";
import type { ILandingPad } from "@/frontend/universe/orbitalFacility/landingPadProvider";
import type { SpaceObject } from "@/frontend/universe/systemObject";

import { CollisionMask } from "@/settings";

import { SpaceDots } from "../assets/procedural/spaceDots";
import { Altimeter } from "./altimeter";
import { canEngageWarpDrive } from "./components/warpDriveUtils";
import type { WarpInfluence } from "./components/warpInfluence";
import { LandingComputer, LandingComputerStatusBit } from "./landingComputer";
import { SpaceshipInternals } from "./spaceshipInternals";
import { Thruster } from "./thruster";

type ShipState = "flying" | "landing" | "landed" | "taking_off";

type SoundInstances = {
    enableWarpDrive: ISoundInstance;
    disableWarpDrive: ISoundInstance;
    acceleratingWarpDrive: ISoundInstance;
    deceleratingWarpDrive: ISoundInstance;
    hyperSpace: ISoundInstance;
    thruster: ISoundInstance;
};

export class Spaceship implements Transformable, ClusteredLightingRegion {
    readonly shipType: ShipType;

    readonly id: string;

    readonly name: string;

    readonly frame: AbstractMesh;

    readonly aggregate: PhysicsAggregate;
    private readonly collisionObservable: Observable<IPhysicsCollisionEvent>;

    private readonly landingComputer: LandingComputer | null;

    private readonly altimeter: Altimeter;

    private mainEngineThrottle = 0;
    private mainEngineTargetSpeed = metersPerSecond(0);

    private readonly thrusterForce = 8_000_000;

    readonly maxRollSpeed = 2.0;
    readonly maxYawSpeed = 1.0;
    readonly maxPitchSpeed = 3.0;

    private closestWalkableObject: (Transformable & HasBoundingSphere) | null = null;

    private state: ShipState = "flying";

    private nearestObject: SpaceObject | null = null;
    private nearestCelestialBody: CelestialBody | null = null;

    readonly spaceDots: SpaceDots;
    readonly hyperSpaceTunnel: HyperSpaceTunnel;

    private readonly scene: Scene;

    private targetLandingPad: ILandingPad | null = null;

    private readonly internals: SpaceshipInternals;

    private readonly mainThrusters: Array<Thruster> = [];

    private isFuelScooping = false;

    private lowFuelWarningTriggered = false;
    private readonly lowFuelWarningThreshold = 0.2;

    readonly soundInstances: SoundInstances;
    readonly warpDriveSoundMaxVolume = 0.3;
    readonly thrusterSoundMaxVolume = 0.5;

    readonly onFuelScoopStart = new Observable<void>();
    readonly onFuelScoopEnd = new Observable<void>();

    readonly onLowFuelWarning = new Observable<void>();

    readonly onWarpDriveEnabled = new Observable<void>();
    readonly onWarpDriveDisabled = new Observable<boolean>();

    readonly onPlanetaryLandingEngaged = new Observable<void>();
    readonly onLandingObservable = new Observable<void>();
    readonly onLandingCancelled = new Observable<void>();

    readonly onTakeOff = new Observable<void>();

    readonly onAutoPilotEngaged = new Observable<void>();

    readonly boundingExtent: Vector3;

    public static async New(
        serializedSpaceShip: DeepReadonly<SerializedSpaceship>,
        unfitComponents: Set<SerializedComponent>,
        scene: Scene,
        assets: RenderingAssets,
        soundPlayer: ISoundPlayer,
        physicsEngine: PhysicsEngineV2,
    ): Promise<Spaceship> {
        const enableWarpDriveSound = await soundPlayer.createInstance("enable_warp_drive", {
            mask: AudioMasks.STAR_MAP_VIEW,
        });

        const disableWarpDriveSound = await soundPlayer.createInstance("disable_warp_drive", {
            mask: AudioMasks.STAR_MAP_VIEW,
        });

        const acceleratingWarpDriveSound = await soundPlayer.createInstance("accelerating_warp_drive", {
            mask: AudioMasks.STAR_SYSTEM_VIEW,
            initialTargetVolume: 0,
            loop: true,
        });

        const deceleratingWarpDriveSound = await soundPlayer.createInstance("decelerating_warp_drive", {
            mask: AudioMasks.STAR_SYSTEM_VIEW,
            initialTargetVolume: 0,
            loop: true,
        });

        const hyperSpaceSound = await soundPlayer.createInstance("hyper_space", {
            mask: AudioMasks.HYPER_SPACE,
            initialTargetVolume: 0,
            loop: true,
        });

        const thrusterSound = await soundPlayer.createInstance("thruster", {
            mask: AudioMasks.STAR_SYSTEM_VIEW,
            initialTargetVolume: 0,
            loop: true,
        });

        const soundInstances = {
            enableWarpDrive: enableWarpDriveSound,
            disableWarpDrive: disableWarpDriveSound,
            acceleratingWarpDrive: acceleratingWarpDriveSound,
            deceleratingWarpDrive: deceleratingWarpDriveSound,
            hyperSpace: hyperSpaceSound,
            thruster: thrusterSound,
        };

        return new Spaceship(serializedSpaceShip, unfitComponents, scene, assets, soundInstances, physicsEngine);
    }

    private constructor(
        serializedSpaceShip: DeepReadonly<SerializedSpaceship>,
        unfitComponents: Set<SerializedComponent>,
        scene: Scene,
        assets: RenderingAssets,
        soundInstances: SoundInstances,
        physicsEngine: PhysicsEngineV2,
    ) {
        this.id = serializedSpaceShip.id;

        this.name = serializedSpaceShip.name;

        this.shipType = serializedSpaceShip.type;

        const root = assets.objects.wanderer.clone("WandererRoot");
        const frame = root.getChildMeshes(false, (mesh) => mesh.name.includes("frame"))[0];
        if (frame === undefined) {
            throw new Error("Wanderer frame not found");
        }
        frame.setParent(null);
        root.dispose();

        this.frame = frame;

        this.aggregate = new PhysicsAggregate(
            frame,
            PhysicsShapeType.MESH,
            {
                mass: 10_000,
                restitution: 0.2,
            },
            scene,
        );
        this.aggregate.body.setMassProperties({ centerOfMass: Vector3.Zero(), mass: 10_000 });

        this.aggregate.body.disablePreStep = false;
        this.aggregate.body.setAngularDamping(0.9);

        this.aggregate.shape.filterMembershipMask = CollisionMask.DYNAMIC_OBJECTS;
        this.aggregate.shape.filterCollideMask = CollisionMask.EVERYTHING;

        this.aggregate.body.setCollisionCallbackEnabled(true);
        this.collisionObservable = this.aggregate.body.getCollisionObservable();

        for (const child of this.frame.getChildMeshes()) {
            if (child.name.includes("mainThruster")) {
                const mainThruster = new Thruster(child, this.frame.forward.negate(), this.aggregate);
                this.mainThrusters.push(mainThruster);
                continue;
            }
        }

        this.landingComputer = new LandingComputer(this.aggregate, physicsEngine);

        this.altimeter = new Altimeter(physicsEngine);

        const { min: boundingMin, max: boundingMax } = this.getTransform().getHierarchyBoundingVectors();
        this.boundingExtent = boundingMax.subtract(boundingMin);

        this.spaceDots = new SpaceDots(scene, {
            minRadius: this.getBoundingRadius() * 1.5,
            maxRadius: this.getBoundingRadius() * 4,
            width: 0.2,
            minSpeed: 30,
            maxSpeed: 500,
        });
        this.spaceDots.getTransform().parent = this.getTransform();

        this.hyperSpaceTunnel = new HyperSpaceTunnel(this.getTransform().forward, scene, assets.textures.noises);
        this.hyperSpaceTunnel.setParent(this.getTransform());
        this.hyperSpaceTunnel.setEnabled(false);
        this.internals = new SpaceshipInternals(serializedSpaceShip, unfitComponents);

        this.soundInstances = soundInstances;

        this.soundInstances.thruster.play();
        this.soundInstances.acceleratingWarpDrive.play();
        this.soundInstances.deceleratingWarpDrive.play();
        this.soundInstances.hyperSpace.play();

        this.scene = scene;
    }

    public getInternals(): SpaceshipInternals {
        return this.internals;
    }

    public setClosestWalkableObject(object: Transformable & HasBoundingSphere): void {
        this.closestWalkableObject = object;
    }

    public getTransform(): TransformNode {
        return this.aggregate.transformNode;
    }

    public getBoundingRadius(): Meters {
        return meters(this.boundingExtent.length() / 2);
    }

    public getLights(): ReadonlyArray<Light> {
        return this.mainThrusters.map((thruster) => thruster.light);
    }

    public getAltimeter(): Altimeter {
        return this.altimeter;
    }

    public setNearestObject(object: SpaceObject): void {
        this.nearestObject = object;
    }

    public setNearestCelestialBody(celestialBody: CelestialBody): void {
        this.nearestCelestialBody = celestialBody;
    }

    public enableWarpDrive(): void {
        const warpDrive = this.getInternals().getWarpDrive();
        if (warpDrive === null) {
            return;
        }

        warpDrive.enable();

        this.aggregate.body.setLinearVelocity(Vector3.Zero());
        this.aggregate.body.setAngularVelocity(Vector3.Zero());

        this.soundInstances.thruster.setVolume(0);

        this.soundInstances.enableWarpDrive.play();
        this.onWarpDriveEnabled.notifyObservers();
    }

    public disableWarpDrive(): void {
        const warpDrive = this.getInternals().getWarpDrive();
        if (warpDrive === null) {
            return;
        }

        warpDrive.disengage();

        this.soundInstances.disableWarpDrive.play();
        this.onWarpDriveDisabled.notifyObservers(false);
    }

    public emergencyStopWarpDrive(): void {
        const warpDrive = this.getInternals().getWarpDrive();
        if (warpDrive === null) {
            return;
        }

        warpDrive.emergencyStop();

        this.soundInstances.disableWarpDrive.play();
        this.onWarpDriveDisabled.notifyObservers(true);
    }

    /**
     * Sets the warp drive state to idle throttle and minimum speed after an hyperspace jump
     */
    public completeHyperspaceJump(): void {
        this.idleThrottle();

        const warpDrive = this.getInternals().getWarpDrive();
        if (warpDrive === null) {
            return;
        }

        warpDrive.completeHyperspaceJump();
    }

    public toggleWarpDrive(): void {
        const warpDrive = this.getInternals().getWarpDrive();
        if (warpDrive === null) {
            return;
        }

        if (!warpDrive.isEnabled()) {
            this.enableWarpDrive();
        } else {
            this.disableWarpDrive();
        }
    }

    public setMainEngineThrottle(throttle: number): void {
        this.mainEngineThrottle = throttle;
        for (const thruster of this.mainThrusters) {
            thruster.setThrottle(this.mainEngineThrottle);
        }
    }

    /**
     * Sets both main engine and warp drive throttles to idle (0%)
     */
    public idleThrottle(): void {
        this.setMainEngineThrottle(0);

        const warpDrive = this.getInternals().getWarpDrive();
        if (warpDrive !== null) {
            warpDrive.idleThrottle();
        }
    }

    /**
     * Returns the speed of the ship in m/s
     * If warp drive is enabled, returns the warp speed
     * If warp drive is disabled, returns the linear velocity of the ship
     * @returns The speed of the ship in m/s
     */
    public getSpeed(): MetersPerSecond {
        const warpDrive = this.getInternals().getWarpDrive();

        return warpDrive !== null && warpDrive.isEnabled()
            ? warpDrive.getWarpSpeed()
            : metersPerSecond(this.aggregate.body.getLinearVelocity().dot(this.getTransform().forward));
    }

    public getThrottle(): number {
        const warpDrive = this.getInternals().getWarpDrive();
        return warpDrive !== null && warpDrive.isEnabled() ? warpDrive.getThrottle() : this.mainEngineThrottle;
    }

    public increaseMainEngineThrottle(delta: number): void {
        this.mainEngineThrottle = Math.max(-1, Math.min(1, this.mainEngineThrottle + delta));
    }

    public getClosestWalkableObject(): (Transformable & HasBoundingSphere) | null {
        return this.closestWalkableObject;
    }

    /**
     * @param currentVelocity Forward speed used to predict clearance, in meters per second.
     * @returns Whether both nearby geometry and celestial rings permit warp.
     */
    public canEngageWarpDrive(currentVelocity: MetersPerSecond): boolean {
        const transform = this.getTransform();
        const altimeter = this.getAltimeter();
        return (
            (this.nearestObject === null ||
                canEngageWarpDrive(transform, altimeter.getAltitude(), currentVelocity, this.nearestObject)) &&
            (this.nearestCelestialBody === null ||
                this.nearestCelestialBody === this.nearestObject?.object ||
                canEngageWarpDrive(transform, null, currentVelocity, {
                    kind: "orbitalObject",
                    object: this.nearestCelestialBody,
                }))
        );
    }

    public engageSurfaceLanding(landingTarget: TransformNode): void {
        this.state = "landing";
        this.landingComputer?.setTarget({
            kind: "celestial_body",
            celestialBody: landingTarget,
        });

        this.onPlanetaryLandingEngaged.notifyObservers();
    }

    public isAutoPiloted(): boolean {
        return this.landingComputer?.isActive() ?? false;
    }

    public engageLandingOnPad(landingPad: ILandingPad): void {
        this.targetLandingPad = landingPad;
    }

    public getTargetLandingPad(): ILandingPad | null {
        return this.targetLandingPad;
    }

    private completeLanding(): void {
        this.setMainEngineThrottle(0);

        this.state = "landed";

        if (this.targetLandingPad !== null) {
            this.getTransform().setParent(this.targetLandingPad.getTransform());
        }

        this.landingComputer?.setTarget(null);

        this.onLandingObservable.notifyObservers();
    }

    public cancelLanding(): void {
        this.state = "flying";

        this.getTransform().setParent(null);

        this.landingComputer?.setTarget(null);

        this.targetLandingPad = null;

        this.onLandingCancelled.notifyObservers();
    }

    public spawnOnPad(landingPad: ILandingPad): void {
        this.getTransform().setParent(null);
        this.engageLandingOnPad(landingPad);
        this.getTransform().rotationQuaternion = Quaternion.Identity();
        this.getTransform().position.copyFromFloats(0, (landingPad.getPadHeight() + this.boundingExtent.y) / 2, 0);
        this.getTransform().parent = landingPad.getTransform();
        this.completeLanding();
        this.updatePhysicsState();
    }

    public isLanded(): boolean {
        return this.state === "landed";
    }

    public isLanding(): boolean {
        return this.state === "landing";
    }

    public isLandedAtFacility(): boolean {
        return this.isLanded() && this.targetLandingPad !== null;
    }

    public takeOff(): void {
        this.targetLandingPad = null;

        this.getTransform().setParent(null);

        this.state = this.landingComputer === null ? "flying" : "taking_off";

        this.updatePhysicsState();

        if (this.landingComputer === null) {
            this.setMainEngineThrottle(0.2);
        } else {
            this.landingComputer.liftOff();
        }

        this.onTakeOff.notifyObservers();
    }

    private handleFuelScoop(deltaSeconds: Seconds): void {
        const fuelScoop = this.getInternals().getFuelScoop();
        if (fuelScoop === null) {
            return;
        }
        if (this.nearestCelestialBody === null) {
            return;
        }
        if (!["star", "gasPlanet"].includes(this.nearestCelestialBody.model.type)) {
            return;
        }

        const distanceToBody = Vector3.Distance(
            this.getTransform().getAbsolutePosition(),
            this.nearestCelestialBody.getTransform().getAbsolutePosition(),
        );
        const currentFuelPercentage = this.getRemainingFuel() / this.getTotalFuelCapacity();
        if (
            Math.abs(currentFuelPercentage - 1) < 0.01 ||
            distanceToBody > this.nearestCelestialBody.getBoundingRadius() * 2.3
        ) {
            if (this.isFuelScooping) {
                this.isFuelScooping = false;
                this.onFuelScoopEnd.notifyObservers();
            }

            return;
        }

        if (distanceToBody > this.nearestCelestialBody.getBoundingRadius() * 2.0) {
            return;
        }

        if (!this.isFuelScooping) {
            this.isFuelScooping = true;
            this.onFuelScoopStart.notifyObservers();
        }

        let fuelAvailability: number;
        switch (this.nearestCelestialBody.model.type) {
            case "star":
                fuelAvailability = 1;
                break;
            case "gasPlanet":
                fuelAvailability = 0.3;
                break;
            case "neutronStar":
            case "blackHole":
            case "telluricPlanet":
            case "telluricSatellite":
            case "mandelbulb":
            case "juliaSet":
            case "mandelbox":
            case "sierpinskiPyramid":
            case "mengerSponge":
                fuelAvailability = 0;
                break;
            default:
                assertUnreachable(this.nearestCelestialBody.model);
        }

        this.refuel(fuelScoop.fuelPerSecond * fuelAvailability * deltaSeconds);
    }

    private updateWarpDrive(deltaSeconds: Seconds): void {
        const warpDrive = this.getInternals().getWarpDrive();
        if (warpDrive === null) {
            return;
        }

        const warpSpeed = this.aggregate.transformNode.forward.scale(warpDrive.getWarpSpeed());
        this.spaceDots.update(deltaSeconds);

        const warpInfluences: Array<WarpInfluence> = [];
        const shipPosition = this.getTransform().getAbsolutePosition();
        const shipForward = this.aggregate.transformNode.forward;

        if (warpDrive.isEnabled()) {
            if (!this.canEngageWarpDrive(this.getSpeed())) {
                this.emergencyStopWarpDrive();
                return;
            }

            if (this.nearestObject !== null) {
                warpInfluences.push({
                    type: "solid",
                    volume: {
                        center: this.nearestObject.object.getTransform().getAbsolutePosition(),
                        radius: this.nearestObject.object.getBoundingRadius(),
                    },
                });
            }

            if (this.nearestCelestialBody !== null) {
                // if the spaceship goes too close to planetary rings, stop the warp drive to avoid collision with asteroids
                const asteroidField = this.nearestCelestialBody.asteroidField;

                if (asteroidField !== null) {
                    warpInfluences.push({
                        type: "ring",
                        volume: asteroidField.getRingVolume(),
                    });
                }
            }

            this.mainThrusters.forEach((thruster) => {
                thruster.setThrottle(0);
            });

            translate(this.getTransform(), warpSpeed.scale(deltaSeconds));

            this.soundInstances.thruster.setVolume(0);

            if (!warpDrive.isAccelerating()) {
                this.soundInstances.acceleratingWarpDrive.setVolume(0);
                this.soundInstances.deceleratingWarpDrive.setVolume(this.warpDriveSoundMaxVolume);
            } else {
                this.soundInstances.acceleratingWarpDrive.setVolume(this.warpDriveSoundMaxVolume);
                this.soundInstances.deceleratingWarpDrive.setVolume(0);
            }
        }

        warpDrive.update(warpInfluences, shipPosition, shipForward, deltaSeconds);

        if (warpDrive.isEnabled()) {
            this.spaceDots.setThrottle(1 - Math.exp(-0.2 - (0.05 * warpDrive.getWarpSpeed()) / C));
        } else {
            this.spaceDots.setThrottle(0);
            this.spaceDots.setSteering(radians(0), radians(0));
        }
    }

    private updatePhysicsState(): void {
        const currentMotionType = this.aggregate.body.getMotionType();
        const warpDrive = this.getInternals().getWarpDrive();
        switch (this.state) {
            case "landed":
                if (currentMotionType !== PhysicsMotionType.STATIC) {
                    this.aggregate.body.setMotionType(PhysicsMotionType.STATIC);
                    this.aggregate.shape.filterCollideMask = CollisionMask.EVERYTHING & ~CollisionMask.ENVIRONMENT;
                }
                break;
            case "flying":
            case "landing":
            case "taking_off":
                if (warpDrive !== null && warpDrive.isEnabled()) {
                    if (currentMotionType !== PhysicsMotionType.ANIMATED) {
                        this.aggregate.body.setMotionType(PhysicsMotionType.ANIMATED);
                        this.aggregate.shape.filterCollideMask = CollisionMask.EVERYTHING;
                    }
                } else if (currentMotionType !== PhysicsMotionType.DYNAMIC) {
                    this.aggregate.body.setMotionType(PhysicsMotionType.DYNAMIC);
                    this.aggregate.shape.filterCollideMask = CollisionMask.EVERYTHING;
                }
                break;
            default:
                assertUnreachable(this.state);
        }
    }

    public update(deltaSeconds: Seconds): void {
        this.getTransform().computeWorldMatrix(true);
        const thrusters = this.getInternals().getThrusters();
        this.mainEngineTargetSpeed = metersPerSecond(this.mainEngineThrottle * (thrusters?.maxSpeed ?? 0));
        if (this.targetLandingPad !== null) {
            this.mainEngineTargetSpeed = metersPerSecond(this.mainEngineTargetSpeed / 8);
        }

        const warpDrive = this.getInternals().getWarpDrive();
        const fuelToBurn =
            warpDrive !== null && warpDrive.isEnabled()
                ? deltaSeconds * warpDrive.getFuelConsumptionRate(this.getSpeed())
                : deltaSeconds * this.mainEngineThrottle * 0.02;
        if (fuelToBurn < this.getRemainingFuel()) {
            this.burnFuel(fuelToBurn);
        } else {
            this.emergencyStopWarpDrive();
            this.setMainEngineThrottle(0);
        }

        this.updateWarpDrive(deltaSeconds);

        if (this.nearestCelestialBody !== null) {
            const shipPosition = this.getTransform().getAbsolutePosition();
            const planetCenter = this.nearestCelestialBody.getTransform().getAbsolutePosition();
            const gravityDir = planetCenter.subtract(shipPosition).normalize();
            this.altimeter.update(shipPosition, gravityDir);
        }

        this.handleFuelScoop(deltaSeconds);

        this.updatePhysicsState();

        // Low fuel warning check
        const fuelPercentage = this.getRemainingFuel() / this.getTotalFuelCapacity();
        if (fuelPercentage < this.lowFuelWarningThreshold && fuelPercentage > 0 && !this.lowFuelWarningTriggered) {
            this.onLowFuelWarning.notifyObservers();
            this.lowFuelWarningTriggered = true;
        }
        // Reset the warning if fuel is above the threshold
        if (fuelPercentage >= this.lowFuelWarningThreshold) {
            this.lowFuelWarningTriggered = false;
        }

        if ((warpDrive === null || warpDrive.isDisabled()) && this.state !== "landed") {
            const linearVelocity = this.aggregate.body.getLinearVelocity();
            const forwardDirection = this.getTransform().forward;
            const forwardSpeed = metersPerSecond(Vector3.Dot(linearVelocity, forwardDirection));

            this.applyMainEngineForces(forwardSpeed, linearVelocity, forwardDirection);

            this.mainThrusters.forEach((thruster) => {
                thruster.setThrottle(this.mainEngineThrottle);
            });

            this.soundInstances.acceleratingWarpDrive.setVolume(0);
            this.soundInstances.deceleratingWarpDrive.setVolume(0);

            this.tryAutoLand();
        }

        if (this.landingComputer !== null) {
            const landingComputerStatus = this.landingComputer.update(deltaSeconds);
            switch (landingComputerStatus) {
                case LandingComputerStatusBit.PROGRESS:
                    break;
                case LandingComputerStatusBit.LANDING_COMPLETE:
                    this.completeLanding();
                    break;
                case LandingComputerStatusBit.LIFTOFF_COMPLETE:
                    this.state = "flying";
                    this.setMainEngineThrottle(0.2);
                    break;
                case LandingComputerStatusBit.TIMEOUT:
                    if (this.state === "taking_off") {
                        this.state = "flying";
                    } else {
                        this.cancelLanding();
                    }
                    break;
                case LandingComputerStatusBit.IDLE:
                    break;
                case LandingComputerStatusBit.NO_LANDING_SPOT:
                    this.cancelLanding();
                    break;
                default:
                    assertUnreachable(landingComputerStatus);
            }
        }

        if (this.isAutoPiloted()) {
            this.setMainEngineThrottle(0);
        }

        for (const thruster of this.mainThrusters) {
            thruster.update(deltaSeconds);
        }
    }

    private applyMainEngineForces(
        forwardSpeed: MetersPerSecond,
        linearVelocity: Vector3,
        forwardDirection: Vector3,
    ): void {
        if (this.mainEngineThrottle !== 0) {
            const throttleVolume = Math.abs(this.mainEngineThrottle) * this.thrusterSoundMaxVolume;
            this.soundInstances.thruster.setVolume(throttleVolume);
        } else {
            this.soundInstances.thruster.setVolume(0);
        }

        if (!this.isAutoPiloted()) {
            const speedDifference = forwardSpeed - this.mainEngineTargetSpeed;
            if (Math.abs(speedDifference) > 2) {
                if (speedDifference < 0) {
                    this.aggregate.body.applyForce(
                        forwardDirection.scale(this.thrusterForce),
                        this.aggregate.body.getObjectCenterWorld(),
                    );
                } else {
                    this.aggregate.body.applyForce(
                        forwardDirection.scale(-0.7 * this.thrusterForce),
                        this.aggregate.body.getObjectCenterWorld(),
                    );
                }
            }

            // damp other speed
            const otherSpeed = linearVelocity.subtract(forwardDirection.scale(forwardSpeed));
            this.aggregate.body.applyForce(otherSpeed.scale(-5000), this.aggregate.body.getObjectCenterWorld());
        }
    }

    private tryAutoLand(): void {
        const targetLandingPad = this.targetLandingPad;
        const landingComputer = this.landingComputer;
        if (targetLandingPad === null || landingComputer === null) {
            return;
        }

        const shipRelativePosition = this.getTransform()
            .getAbsolutePosition()
            .subtract(targetLandingPad.getTransform().getAbsolutePosition());
        const distanceToPad = shipRelativePosition.length();
        const verticalDistance = Vector3.Dot(shipRelativePosition, targetLandingPad.getTransform().up);
        if (distanceToPad >= 600 || verticalDistance <= 0) {
            return;
        }

        if (this.state !== "landing") {
            landingComputer.setTarget({
                kind: "landing_pad",
                landingPad: targetLandingPad,
            });

            this.state = "landing";

            this.onAutoPilotEngaged.notifyObservers();
        }
    }

    public getTotalFuelCapacity(): number {
        return this.getInternals()
            .getFuelTanks()
            .reduce((acc, tank) => acc + tank.getMaxFuel(), 0);
    }

    public getRemainingFuel(): number {
        return this.getInternals()
            .getFuelTanks()
            .reduce((acc, tank) => acc + tank.getCurrentFuel(), 0);
    }

    public burnFuel(amount: number): number {
        if (amount > this.getRemainingFuel()) {
            throw new Error("Not enough fuel in the tanks.");
        }

        let fuelLeftToBurn = amount;
        for (const tank of this.getInternals().getFuelTanks()) {
            const tankRemainingBefore = tank.getCurrentFuel();
            tank.burnFuel(Math.min(fuelLeftToBurn, tankRemainingBefore));
            const tankRemainingAfter = tank.getCurrentFuel();
            fuelLeftToBurn -= tankRemainingBefore - tankRemainingAfter;
        }

        return amount - fuelLeftToBurn;
    }

    public refuel(amount: number): number {
        let fuelLeftToRefuel = amount;
        for (const tank of this.getInternals().getFuelTanks()) {
            const tankRemainingBefore = tank.getCurrentFuel();
            tank.fill(Math.min(fuelLeftToRefuel, tank.getMaxFuel() - tankRemainingBefore));
            const tankRemainingAfter = tank.getCurrentFuel();
            fuelLeftToRefuel -= tankRemainingAfter - tankRemainingBefore;
        }

        return amount - fuelLeftToRefuel;
    }

    public getMainThrusters(): Array<Thruster> {
        return this.mainThrusters;
    }

    public static async CreateDefault(
        scene: Scene,
        assets: RenderingAssets,
        soundPlayer: ISoundPlayer,
        physicsEngine: PhysicsEngineV2,
    ): Promise<Spaceship> {
        return Spaceship.Deserialize(
            getDefaultSerializedSpaceship(),
            new Set(),
            scene,
            assets,
            soundPlayer,
            physicsEngine,
        );
    }

    public static async Deserialize(
        serializedSpaceship: DeepReadonly<SerializedSpaceship>,
        unfitComponents: Set<SerializedComponent>,
        scene: Scene,
        assets: RenderingAssets,
        soundPlayer: ISoundPlayer,
        physicsEngine: PhysicsEngineV2,
    ): Promise<Spaceship> {
        return Spaceship.New(serializedSpaceship, unfitComponents, scene, assets, soundPlayer, physicsEngine);
    }

    public serialize(): SerializedSpaceship {
        switch (this.shipType) {
            case "WANDERER":
                return {
                    id: this.id,
                    name: this.name,
                    type: this.shipType,
                    components: this.getInternals().serialize(),
                };
            default:
                return assertUnreachable(this.shipType);
        }
    }

    public dispose(soundPlayer: ISoundPlayer): void {
        soundPlayer.freeInstance(this.soundInstances.enableWarpDrive);
        soundPlayer.freeInstance(this.soundInstances.disableWarpDrive);
        soundPlayer.freeInstance(this.soundInstances.acceleratingWarpDrive);
        soundPlayer.freeInstance(this.soundInstances.deceleratingWarpDrive);
        soundPlayer.freeInstance(this.soundInstances.thruster);
        soundPlayer.freeInstance(this.soundInstances.hyperSpace);

        this.mainThrusters.forEach((thruster) => {
            thruster.dispose();
        });
        this.mainThrusters.length = 0;
        this.spaceDots.dispose();
        this.hyperSpaceTunnel.dispose();
        this.aggregate.dispose();
        this.frame.dispose();

        this.onWarpDriveEnabled.clear();
        this.onWarpDriveDisabled.clear();

        this.onFuelScoopStart.clear();
        this.onFuelScoopEnd.clear();

        this.onPlanetaryLandingEngaged.clear();
        this.onLandingObservable.clear();
    }
}
