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
import type { Vector2 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes";
import { Observable } from "@babylonjs/core/Misc/observable";
import { Tools } from "@babylonjs/core/Misc/tools";
import type { Scene } from "@babylonjs/core/scene";
import { meters, metersPerSecond, radians, seconds } from "@cosmos-journeyer/physics";
import type { Radians, Seconds } from "@cosmos-journeyer/physics";
import type { TFunction } from "i18next";

import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import type { ITts } from "@/frontend/audio/tts";
import type { Controls } from "@/frontend/controls";
import { createCameraShakeAnimation } from "@/frontend/helpers/animations/cameraShake";
import { pressInteractionToStrings } from "@/frontend/helpers/inputControlsString";
import { pitch, roll, yaw } from "@/frontend/helpers/transform";
import { StarSystemInputs } from "@/frontend/inputs/starSystemInputs";
import { LandingPadSize } from "@/frontend/universe/orbitalFacility/landingPadProvider";
import type { ILandingPad } from "@/frontend/universe/orbitalFacility/landingPadProvider";
import type { LandableFacility } from "@/frontend/universe/systemObject";

import { getGlobalKeyboardLayoutMap } from "@/utils/keyboardAPI";
import { lerp, lerpAngle, lerpSmooth } from "@/utils/math";
import { getPhysicsEngineV2 } from "@/utils/physicsEngineV2";

import { CustomAnimation } from "../helpers/animations/customAnimation";
import { easeInOutCubic, slerpSmoothToRef } from "../helpers/animations/interpolations";
import type { INotificationManager } from "../ui/notificationManager";
import { Spaceship } from "./spaceship";
import { SpaceShipControlsInputs } from "./spaceShipControlsInputs";
import { thirdPersonCameraPresets } from "./thirdPersonCameraPresets";
import type { ThirdPersonCameraPreset, ThirdPersonCameraPresetNames } from "./thirdPersonCameraPresets";

type CameraPresetInput = (typeof SpaceShipControlsInputs.map)["resetCamera"];

export class ShipControls implements Controls {
    private spaceship: Spaceship;
    private readonly spaceDotsYawResponse = 5.0;
    private readonly spaceDotsPitchResponse = 5.0;

    readonly thirdPersonCamera: ArcRotateCamera;
    private thirdPersonCameraAnimation: CustomAnimation<ThirdPersonCameraPreset> | null = null;
    readonly thirdPersonCameraTransform: TransformNode;

    readonly firstPersonCamera: FreeCamera;

    private activeCamera: Camera;

    private cameraShakeAnimation: CustomAnimation<Vector2> | null = null;

    private closestLandableFacility: LandableFacility | null = null;
    private landingReservation: { facility: LandableFacility; pad: ILandingPad } | null = null;

    private targetFov = Tools.ToRadians(60);

    readonly onToggleWarpDrive = new Observable<boolean>();

    readonly onCompleteLanding = new Observable<void>();

    private readonly rotationInertia = Vector3.Zero();

    private readonly toggleWarpDriveHandler: () => void;
    private readonly toggleCameraHandler: () => void;
    private readonly landingHandler: () => void;
    private readonly emitLandingRequestHandler: () => void;
    private readonly throttleToZeroHandler: () => void;
    private readonly resetCameraHandler: (presetName: ThirdPersonCameraPresetNames) => void;
    private readonly cameraPresetInputHandlers: Array<{
        readonly input: CameraPresetInput;
        readonly handler: () => void;
    }> = [];

    private readonly tts: ITts;
    private readonly soundPlayer: ISoundPlayer;
    private readonly notificationManager: INotificationManager;
    private readonly t: TFunction;

    constructor(
        ship: Spaceship,
        scene: Scene,
        soundPlayer: ISoundPlayer,
        tts: ITts,
        notificationManager: INotificationManager,
        t: TFunction,
    ) {
        this.spaceship = ship;

        this.soundPlayer = soundPlayer;
        this.tts = tts;
        this.notificationManager = notificationManager;
        this.t = t;

        this.firstPersonCamera = new FreeCamera("shipFirstPersonCamera", Vector3.Zero(), scene);
        this.firstPersonCamera.parent = this.getTransform();
        this.firstPersonCamera.position = new Vector3(0, 1.75, -8);
        this.firstPersonCamera.minZ = 0.1;
        this.firstPersonCamera.rotationQuaternion = Quaternion.Identity();
        this.firstPersonCamera.speed = 0;

        this.thirdPersonCameraTransform = new TransformNode("thirdPersonCameraTransform", scene);
        this.thirdPersonCameraTransform.rotationQuaternion = Quaternion.Identity();

        this.thirdPersonCamera = new ArcRotateCamera(
            "shipThirdPersonCamera",
            thirdPersonCameraPresets.behindCentered.alpha,
            thirdPersonCameraPresets.behindCentered.beta,
            thirdPersonCameraPresets.behindCentered.radius,
            Vector3.Zero(),
            scene,
        );
        this.thirdPersonCamera.parent = this.thirdPersonCameraTransform;
        this.thirdPersonCamera.lowerRadiusLimit =
            (1.5 *
                Math.max(
                    this.spaceship.boundingExtent.x,
                    this.spaceship.boundingExtent.y,
                    this.spaceship.boundingExtent.z,
                )) /
            2;
        this.thirdPersonCamera.upperRadiusLimit = 500;

        this.activeCamera = this.thirdPersonCamera;

        this.cameraShakeAnimation = null;

        this.toggleWarpDriveHandler = async (): Promise<void> => {
            const spaceship = this.getSpaceship();
            const warpDrive = spaceship.getInternals().getWarpDrive();
            if (warpDrive === null) {
                return;
            }

            if (warpDrive.isDisabled() && !spaceship.canEngageWarpDrive(metersPerSecond(0))) {
                tts.sayNow("Charlotte", "cannot_engage_warp_drive");
                return;
            }

            const keyboardLayoutMap = await getGlobalKeyboardLayoutMap();

            spaceship.toggleWarpDrive();
            if (warpDrive.isEnabled()) {
                tts.sayNow("Charlotte", "engaging_warp_drive");
                spaceship.setMainEngineThrottle(0);
                this.cameraShakeAnimation = createCameraShakeAnimation(this.thirdPersonCamera, 0.006, seconds(1.0));
            } else {
                tts.sayNow("Charlotte", "warp_drive_disengaged");
                this.cameraShakeAnimation = createCameraShakeAnimation(this.thirdPersonCamera, 0.006, seconds(0.5));

                if (this.closestLandableFacility !== null) {
                    const distanceToLandingFacility = Vector3.Distance(
                        this.getTransform().getAbsolutePosition(),
                        this.closestLandableFacility.getTransform().getAbsolutePosition(),
                    );
                    if (distanceToLandingFacility < 500e3) {
                        const bindingsString = pressInteractionToStrings(
                            SpaceShipControlsInputs.map.emitLandingRequest,
                            keyboardLayoutMap,
                        ).join(", ");
                        this.notificationManager.create(
                            "space-station",
                            "info",
                            `Don't forget to send a landing request with ${bindingsString} before approaching the facility`,
                            5000,
                        );
                    }
                }
            }
        };

        SpaceShipControlsInputs.map.toggleWarpDrive.on("complete", this.toggleWarpDriveHandler);

        this.landingHandler = async (): Promise<void> => {
            const spaceship = this.getSpaceship();
            const warpDrive = spaceship.getInternals().getWarpDrive();
            if (warpDrive !== null && warpDrive.isEnabled()) {
                const keyboardLayout = await getGlobalKeyboardLayoutMap();
                const relevantKeys = pressInteractionToStrings(
                    SpaceShipControlsInputs.map.toggleWarpDrive,
                    keyboardLayout,
                );
                this.notificationManager.create(
                    "spaceship",
                    "error",
                    `Cannot land while warp drive is enabled. You can use ${relevantKeys.join(", ")} to toggle your warp drive.`,
                    5000,
                );
                return;
            }

            const closestWalkableObject = spaceship.getClosestWalkableObject();
            if (closestWalkableObject === null) {
                return;
            }

            const distance = Vector3.Distance(
                this.getTransform().getAbsolutePosition(),
                closestWalkableObject.getTransform().getAbsolutePosition(),
            );

            // If the object is too far, don't engage landing
            if (distance > closestWalkableObject.getBoundingRadius() + 100e3) {
                this.notificationManager.create("spaceship", "error", "Too high to land", 2000);
                return;
            }

            spaceship.engageSurfaceLanding(closestWalkableObject.getTransform());
        };

        SpaceShipControlsInputs.map.landing.on("complete", this.landingHandler);

        this.emitLandingRequestHandler = () => {
            this.requestLanding();
        };

        SpaceShipControlsInputs.map.emitLandingRequest.on("complete", this.emitLandingRequestHandler);

        this.throttleToZeroHandler = (): void => {
            const spaceship = this.getSpaceship();
            spaceship.setMainEngineThrottle(0);

            const warpDrive = spaceship.getInternals().getWarpDrive();
            if (warpDrive !== null) {
                warpDrive.increaseThrottle(-warpDrive.getThrottle());
            }
        };

        SpaceShipControlsInputs.map.throttleToZero.on("complete", this.throttleToZeroHandler);

        this.toggleCameraHandler = (): void => {
            if (this.activeCamera === this.firstPersonCamera) {
                this.switchToThirdPersonCamera();
            } else {
                this.switchToFirstPersonCamera();
            }
        };

        SpaceShipControlsInputs.map.toggleCamera.on("complete", this.toggleCameraHandler);

        this.resetCameraHandler = (presetName: ThirdPersonCameraPresetNames): void => {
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
        };

        this.bindCameraPresetInput(SpaceShipControlsInputs.map.resetCamera, "behindCentered");
        this.bindCameraPresetInput(SpaceShipControlsInputs.map.switchToCameraPreset1, "frontCentered");
        this.bindCameraPresetInput(SpaceShipControlsInputs.map.switchToCameraPreset2, "onRightWing");
        this.bindCameraPresetInput(SpaceShipControlsInputs.map.switchToCameraPreset3, "onLeftWing");
        this.bindCameraPresetInput(SpaceShipControlsInputs.map.switchToCameraPreset4, "underBelly");
        this.bindCameraPresetInput(SpaceShipControlsInputs.map.switchToCameraPreset5, "cockpitSelfie");
        this.bindCameraPresetInput(SpaceShipControlsInputs.map.switchToCameraPreset6, "rearBelow");

        this.setSpaceship(ship);
    }

    private bindCameraPresetInput(input: CameraPresetInput, presetName: ThirdPersonCameraPresetNames): void {
        const handler = (): void => {
            this.resetCameraHandler(presetName);
        };

        input.on("complete", handler);
        this.cameraPresetInputHandlers.push({ input, handler });
    }

    private handleUpDownInput(): void {
        const spaceship = this.spaceship;
        if (spaceship.isLanded()) {
            this.takeOff();
        } else if (spaceship.isLanding()) {
            this.cancelLandingRequest();
            spaceship.cancelLanding();
        }
        if (!spaceship.isAutoPiloted()) {
            spaceship.aggregate.body.applyForce(
                this.getTransform().up.scale(9.8 * 10_000 * SpaceShipControlsInputs.map.upDown.value),
                spaceship.aggregate.body.getObjectCenterWorld(),
            );
        }
    }

    public requestLanding(): void {
        const spaceship = this.getSpaceship();
        if (spaceship.isLanded() || spaceship.isLanding() || spaceship.getTargetLandingPad() !== null) {
            return;
        }
        if (this.closestLandableFacility === null) {
            return;
        }
        const landingPad = this.closestLandableFacility.getLandingPadProvider().handleLandingRequest({
            minimumPadSize: LandingPadSize.SMALL,
        });
        if (landingPad === null) {
            this.notificationManager.create("space-station", "error", "Landing request rejected", 2000);
            return;
        }

        this.tts.enqueueSay("Charlotte", "landing_request_granted");
        this.notificationManager.create(
            "space-station",
            "success",
            `Landing request granted. Proceed to ${landingPad.getTransform().name}`,
            10_000,
        );
        this.landingReservation = { facility: this.closestLandableFacility, pad: landingPad };
        spaceship.engageLandingOnPad(landingPad);
    }

    public spawnOnPad(facility: LandableFacility, pad: ILandingPad): void {
        this.landingReservation = { facility, pad };
        this.closestLandableFacility = facility;
        this.spaceship.spawnOnPad(pad);
    }

    public getLandingFacility(): LandableFacility | null {
        return this.landingReservation?.facility ?? null;
    }

    public takeOff(): void {
        this.cancelLandingRequest();
        this.spaceship.takeOff();
    }

    private cancelLandingRequest(): void {
        if (this.landingReservation === null) {
            return;
        }
        const { facility, pad } = this.landingReservation;
        facility.getLandingPadProvider().cancelLandingRequest(pad);
        this.landingReservation = null;
    }

    public getTransform(): TransformNode {
        return this.getSpaceship().getTransform();
    }

    public shouldLockPointer(): boolean {
        return false;
    }

    public getActiveCamera(): Camera {
        return this.activeCamera;
    }

    public getCameras(): Array<Camera> {
        return [this.thirdPersonCamera, this.firstPersonCamera];
    }

    public switchToFirstPersonCamera(): void {
        this.activeCamera = this.firstPersonCamera;
    }

    public switchToThirdPersonCamera(): void {
        this.activeCamera = this.thirdPersonCamera;
    }

    public setClosestLandableFacility(facility: LandableFacility | null): void {
        this.closestLandableFacility = facility;
    }

    public getClosestLandableFacility(): LandableFacility | null {
        return this.closestLandableFacility;
    }

    public update(deltaSeconds: Seconds): void {
        const spaceship = this.getSpaceship();
        let [inputRoll, inputPitch] = SpaceShipControlsInputs.map.rollPitch.value;
        if (SpaceShipControlsInputs.map.ignorePointer.value > 0 || spaceship.isAutoPiloted()) {
            inputRoll *= 0;
            inputPitch *= 0;
        }

        let spaceDotsYawIntent: Radians = radians(0);
        let spaceDotsPitchIntent: Radians = radians(0);

        const warpDrive = spaceship.getInternals().getWarpDrive();
        if (warpDrive !== null && warpDrive.isEnabled()) {
            const nextRotationInertiaX = lerpSmooth(this.rotationInertia.x, inputRoll, seconds(0.07), deltaSeconds);
            const nextRotationInertiaY = lerpSmooth(this.rotationInertia.y, inputPitch, seconds(0.07), deltaSeconds);
            spaceDotsYawIntent = radians(this.spaceDotsYawResponse * nextRotationInertiaX);
            spaceDotsPitchIntent = radians(this.spaceDotsPitchResponse * nextRotationInertiaY);
        }

        spaceship.spaceDots.setSteering(spaceDotsYawIntent, spaceDotsPitchIntent);
        spaceship.update(deltaSeconds);

        if (this.cameraShakeAnimation !== null && !this.cameraShakeAnimation.isFinished()) {
            this.cameraShakeAnimation.update(deltaSeconds);
            const { x: alpha, y: beta } = this.cameraShakeAnimation.getCurrentValue();
            this.thirdPersonCamera.alpha = alpha;
            this.thirdPersonCamera.beta = beta;
        }

        if (warpDrive === null || warpDrive.isDisabled()) {
            spaceship.increaseMainEngineThrottle(deltaSeconds * SpaceShipControlsInputs.map.throttle.value);

            if (SpaceShipControlsInputs.map.upDown.value !== 0) {
                this.handleUpDownInput();
            }

            if (!spaceship.isLanded()) {
                const shipForward = this.getTransform().forward;
                const shipUp = this.getTransform().up;
                const shipRight = this.getTransform().right;

                const angularVelocity = spaceship.aggregate.body.getAngularVelocity();

                const angularImpulse = Vector3.Zero();

                const authority = 70_000;

                const currentRoll = angularVelocity.dot(shipForward);
                const targetRoll = this.spaceship.maxRollSpeed * inputRoll;
                angularImpulse.addInPlace(shipForward.scale(authority * (targetRoll - currentRoll)));

                const currentYaw = angularVelocity.dot(shipUp);
                const targetYaw = -this.spaceship.maxYawSpeed * inputRoll;
                angularImpulse.addInPlace(shipUp.scale(authority * (targetYaw - currentYaw)));

                const currentPitch = angularVelocity.dot(shipRight);
                const targetPitch = this.spaceship.maxPitchSpeed * inputPitch;
                angularImpulse.addInPlace(shipRight.scale(authority * (targetPitch - currentPitch)));

                spaceship.aggregate.body.applyAngularImpulse(angularImpulse);
            }
        } else {
            warpDrive.increaseThrottle(0.5 * deltaSeconds * SpaceShipControlsInputs.map.throttle.value);

            this.rotationInertia.x = lerpSmooth(this.rotationInertia.x, inputRoll, seconds(0.07), deltaSeconds);
            this.rotationInertia.y = lerpSmooth(this.rotationInertia.y, inputPitch, seconds(0.07), deltaSeconds);

            roll(this.getTransform(), radians(this.spaceship.maxRollSpeed * this.rotationInertia.x * deltaSeconds));
            yaw(this.getTransform(), radians(-this.spaceship.maxYawSpeed * this.rotationInertia.x * deltaSeconds));
            pitch(this.getTransform(), radians(this.spaceship.maxPitchSpeed * this.rotationInertia.y * deltaSeconds));
        }

        this.thirdPersonCameraTransform.position.copyFrom(this.getTransform().getAbsolutePosition());
        this.thirdPersonCameraTransform.rotationQuaternion = slerpSmoothToRef(
            this.getTransform().absoluteRotationQuaternion,
            this.thirdPersonCameraTransform.rotationQuaternion ?? Quaternion.Identity(),
            seconds(0.3),
            deltaSeconds,
            this.thirdPersonCameraTransform.rotationQuaternion ?? Quaternion.Identity(),
        );
        this.thirdPersonCameraTransform.computeWorldMatrix(true);

        this.targetFov = Tools.ToRadians(60 + 10 * spaceship.getThrottle());
        this.thirdPersonCamera.fov = lerpSmooth(
            this.thirdPersonCamera.fov,
            this.targetFov,
            seconds(0.08),
            deltaSeconds,
        );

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
    }

    public syncThirdPersonCameraPosition(): void {
        const shipTransform = this.getTransform();
        shipTransform.computeWorldMatrix(true);

        this.thirdPersonCameraTransform.position.copyFrom(shipTransform.getAbsolutePosition());
        this.thirdPersonCameraTransform.computeWorldMatrix(true);
        this.thirdPersonCamera.getViewMatrix(true);
    }

    syncCameraTransform(): void {
        this.thirdPersonCameraTransform.rotationQuaternion?.copyFrom(this.getTransform().absoluteRotationQuaternion);
        this.thirdPersonCameraTransform.position.copyFrom(this.getTransform().getAbsolutePosition());
    }

    reset(): void {
        this.cancelLandingRequest();
        this.switchToThirdPersonCamera();
        this.resetCameraHandler("behindCentered");
        this.closestLandableFacility = null;
    }

    setSpaceship(ship: Spaceship): void {
        this.spaceship = ship;
        this.firstPersonCamera.parent = this.getTransform();

        this.spaceship.onFuelScoopStart.add(() => {
            this.tts.enqueueSay("Charlotte", "fuel_scooping");
        });

        this.spaceship.onFuelScoopEnd.add(() => {
            this.tts.enqueueSay("Charlotte", "fuel_scooping_complete");
        });

        this.spaceship.onLowFuelWarning.add(() => {
            this.tts.enqueueSay("Charlotte", "low_fuel_warning");
            this.notificationManager.create("spaceship", "warning", this.t("notifications:lowFuelWarning"), 5000);
        });

        this.spaceship.onLandingObservable.add(async () => {
            const keyboardLayoutMap = await getGlobalKeyboardLayoutMap();
            this.tts.enqueueSay("Charlotte", "landing_complete");

            if (!this.getSpaceship().isLandedAtFacility()) {
                const bindingsString = pressInteractionToStrings(
                    StarSystemInputs.map.toggleSpaceShipCharacter,
                    keyboardLayoutMap,
                ).join(", ");
                this.notificationManager.create(
                    "spaceship",
                    "info",
                    this.t("notifications:landingComplete", { bindingsString: bindingsString }),
                    5000,
                );
            }
        });

        this.spaceship.onPlanetaryLandingEngaged.add(() => {
            this.notificationManager.create("spaceship", "info", this.t("notifications:landingSequenceEngaged"), 5000);
            this.tts.enqueueSay("Charlotte", "initiating_planetary_landing");
        });

        this.spaceship.onLandingCancelled.add(() => {
            this.cancelLandingRequest();
            this.notificationManager.create("spaceship", "info", this.t("notifications:landingCancelled"), 5000);
        });

        this.spaceship.onTakeOff.add(() => {
            this.notificationManager.create("spaceship", "info", this.t("notifications:takeOffSuccess"), 2000);
        });

        this.spaceship.onAutoPilotEngaged.add(() => {
            this.notificationManager.create("spaceship", "info", this.t("notifications:autoPilotEngaged"), 10_000);
        });

        this.spaceship.onWarpDriveDisabled.add((isEmergency) => {
            if (isEmergency) {
                this.tts.sayNow("Charlotte", "warp_drive_emergency_shut_down");
            }
            this.onToggleWarpDrive.notifyObservers(false);
        });

        this.spaceship.onWarpDriveEnabled.add(() => {
            this.onToggleWarpDrive.notifyObservers(true);
        });

        this.spaceship.onLandingObservable.add(() => {
            this.onCompleteLanding.notifyObservers();
        });
    }

    getSpaceship(): Spaceship {
        return this.spaceship;
    }

    static async CreateDefault(
        scene: Scene,
        assets: RenderingAssets,
        tts: ITts,
        soundPlayer: ISoundPlayer,
        notificationManager: INotificationManager,
        t: TFunction,
    ): Promise<ShipControls> {
        return new ShipControls(
            await Spaceship.CreateDefault(scene, assets, soundPlayer, getPhysicsEngineV2(scene)),
            scene,
            soundPlayer,
            tts,
            notificationManager,
            t,
        );
    }

    dispose(soundPlayer: ISoundPlayer): void {
        this.cancelLandingRequest();
        this.onToggleWarpDrive.clear();
        this.onCompleteLanding.clear();

        SpaceShipControlsInputs.map.toggleWarpDrive.off("complete", this.toggleWarpDriveHandler);
        SpaceShipControlsInputs.map.landing.off("complete", this.landingHandler);
        SpaceShipControlsInputs.map.emitLandingRequest.off("complete", this.emitLandingRequestHandler);
        SpaceShipControlsInputs.map.throttleToZero.off("complete", this.throttleToZeroHandler);
        SpaceShipControlsInputs.map.toggleCamera.off("complete", this.toggleCameraHandler);
        for (const { input, handler } of this.cameraPresetInputHandlers) {
            input.off("complete", handler);
        }

        this.spaceship.dispose(soundPlayer);
        this.thirdPersonCamera.dispose();
        this.firstPersonCamera.dispose();
    }
}
