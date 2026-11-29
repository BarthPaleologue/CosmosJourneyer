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

import "@babylonjs/core/Animations/animatable";
import "@babylonjs/core/Culling/ray";

import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { GreasedLineMeshColorMode } from "@babylonjs/core/Materials/GreasedLine/greasedLineMaterialInterfaces";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateGreasedLine } from "@babylonjs/core/Meshes/Builders/greasedLineBuilder";
import type { GreasedLineBaseMesh } from "@babylonjs/core/Meshes/GreasedLine/greasedLineBaseMesh";
import { GreasedLineTools } from "@babylonjs/core/Misc/greasedLineTools";
import { Observable } from "@babylonjs/core/Misc/observable";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import type { Scene } from "@babylonjs/core/scene";
import { meters, seconds } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import { starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import type { StarSystemCoordinates } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import type { EncyclopaediaGalactica } from "@/backend/encyclopaedia/encyclopaediaGalactica";
import { ItinerarySchema } from "@/backend/player/serializedPlayer";
import type { Itinerary } from "@/backend/player/serializedPlayer";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import { wrapVector3 } from "@/frontend/helpers/algebra";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import type { Player } from "@/frontend/player/player";
import { StarMapNebulaPostProcess } from "@/frontend/postProcesses/starMapNebulaPostProcess";
import { alertModal } from "@/frontend/ui/dialogModal";
import type { View } from "@/frontend/view";

import { lerp } from "@/utils/math";

import { CustomAnimation } from "../helpers/animations/customAnimation";
import { easeInOutQuadratic } from "../helpers/animations/interpolations";
import type { INotificationManager } from "../ui/notificationManager";
import { StarMap } from "./starMap";
import type { StarMapTextures } from "./starMap";
import { StarMapControls } from "./starMapControls";
import { StarMapInputs } from "./starMapInputs";
import { getGreasedLinePathFromSystemSegments } from "./starMapPath";
import type { StarMapSystemInfoLookup } from "./starMapSystemInfoRegistry";
import { StarMapUI } from "./starMapUI";
import { StellarPathfinder } from "./stellarPathfinder";

// register cosmos journeyer as part of window object
declare global {
    interface Window {
        StarMap: StarMapView;
    }
}

export class StarMapView implements View {
    readonly scene: Scene;
    private readonly controls: StarMapControls;

    private rotationAnimation: CustomAnimation<Quaternion> | null = null;
    private translationAnimation: CustomAnimation<Vector3> | null = null;
    private radiusAnimation: CustomAnimation<number> | null = null;

    private readonly player: Player;

    private readonly encyclopaedia: EncyclopaediaGalactica;

    private readonly universeBackend: UniverseBackend;

    private readonly starMapUI: StarMapUI;

    private selectedSystemCoordinates: StarSystemCoordinates | null = null;
    private currentSystemCoordinates: StarSystemCoordinates | null = null;

    private currentItineraryLine: GreasedLineBaseMesh | null = null;
    private visitedSystemsLines: GreasedLineBaseMesh | null = null;

    private readonly stellarPathfinder: StellarPathfinder;

    public readonly onTargetSetObservable = new Observable<StarSystemCoordinates>();

    private readonly soundPlayer: ISoundPlayer;
    private readonly notificationManager: INotificationManager;
    private readonly t: TFunction;

    private readonly starMap: StarMap;
    private readonly starMapNebulaFog: StarMapNebulaPostProcess;

    constructor(
        player: Player,
        scene: Scene,
        textures: StarMapTextures,
        encyclopaedia: EncyclopaediaGalactica,
        universeBackend: UniverseBackend,
        soundPlayer: ISoundPlayer,
        notificationManager: INotificationManager,
        starMapSystemInfo: StarMapSystemInfoLookup,
        t: TFunction,
    ) {
        this.scene = scene;
        this.scene.onDisposeObservable.addOnce(() => {
            this.starMapUI.dispose();
            this.starMapNebulaFog.dispose();
        });

        this.starMap = new StarMap(universeBackend, textures, this.scene);
        this.starMap.onSystemHoverStart.add((starSystemCoordinates) => {
            this.starMapUI.setHoveredSystem(starSystemCoordinates);
            this.soundPlayer.playNow("hover");
        });
        this.starMap.onSystemHoverEnd.add(() => {
            this.starMapUI.setHoveredSystem(null);
        });
        this.starMap.onSystemPicked.add((starSystemCoordinates) => {
            const starSystemModel = this.universeBackend.getSystemContentModelAt(starSystemCoordinates);
            if (starSystemModel === null) {
                throw new Error(
                    `Could not find star system model for coordinates ${JSON.stringify(starSystemCoordinates)}`,
                );
            }

            this.soundPlayer.playNow("target_lock");
            this.starMapUI.setSelectedSystem(starSystemModel, this.currentSystemCoordinates);
            this.selectedSystemCoordinates = starSystemCoordinates;
            this.focusOnSystem(starSystemCoordinates, false);
        });

        this.soundPlayer = soundPlayer;
        this.notificationManager = notificationManager;
        this.t = t;

        this.controls = new StarMapControls(this.scene);
        this.controls.getCameras().forEach((camera) => (camera.minZ = 0.01));

        this.controls.getActiveCamera().attachControl();

        this.player = player;

        this.encyclopaedia = encyclopaedia;
        this.universeBackend = universeBackend;

        this.stellarPathfinder = new StellarPathfinder(universeBackend);

        this.starMapUI = new StarMapUI(
            this.scene,
            this.player,
            this.universeBackend,
            this.soundPlayer,
            starMapSystemInfo,
            t,
        );
        this.starMapUI.onSystemFocusObservable.add((starSystemCoordinates) => {
            this.focusOnSystem(starSystemCoordinates, false);
        });

        this.starMapUI.shortHandUIPlotItineraryButton.addEventListener("click", async () => {
            if (this.currentSystemCoordinates === null) {
                await alertModal("current system seed is null!", this.soundPlayer, this.t);
                return;
            }
            if (this.selectedSystemCoordinates === null) {
                await alertModal("selected system seed is null!", this.soundPlayer, this.t);
                return;
            }

            const playerCurrentSpaceship = this.player.instancedSpaceships.at(0);
            if (playerCurrentSpaceship === undefined) {
                await alertModal("You do not own a spaceship! What have you done???", this.soundPlayer, this.t);
                return;
            }

            const warpDrive = playerCurrentSpaceship.getInternals().getWarpDrive();

            if (warpDrive === null) {
                await alertModal(
                    "Your current spaceship has no warp drive! Install a warp drive to plot an itinerary.",
                    this.soundPlayer,
                    this.t,
                );
                return;
            }

            const jumpRange = warpDrive.rangeLY;

            if (starSystemCoordinatesEquals(this.selectedSystemCoordinates, this.currentSystemCoordinates)) {
                return;
            }
            this.soundPlayer.playNow("click");
            this.stellarPathfinder.init(this.currentSystemCoordinates, this.selectedSystemCoordinates, jumpRange);
        });

        StarMapInputs.map.focusOnCurrentSystem.on("complete", () => {
            this.focusOnCurrentSystem(false);
        });

        const glowLayer = new GlowLayer("GlowLayer", this.scene);
        glowLayer.intensity = 0.5;

        this.starMapNebulaFog = new StarMapNebulaPostProcess(this.scene, this.controls.getActiveCamera());

        const pipeline = new DefaultRenderingPipeline("pipeline", false, this.scene, this.controls.getCameras());
        pipeline.fxaaEnabled = true;

        pipeline.imageProcessing.exposure = 1.2;
        pipeline.imageProcessing.contrast = 1.0;

        const colorCurves = new ColorCurves();
        colorCurves.globalSaturation = 50;
        pipeline.imageProcessing.colorCurvesEnabled = true;
        pipeline.imageProcessing.colorCurves = colorCurves;

        pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;

        this.scene.onBeforeRenderObservable.add(async () => {
            const deltaSeconds = getDeltaSeconds(this.scene.getEngine());

            if (this.rotationAnimation !== null && !this.rotationAnimation.isFinished()) {
                this.rotationAnimation.update(deltaSeconds);
                this.controls.getTransform().rotationQuaternion = this.rotationAnimation.getCurrentValue();
            }
            if (this.translationAnimation !== null && !this.translationAnimation.isFinished()) {
                this.translationAnimation.update(deltaSeconds);
                this.controls.getTransform().position = this.translationAnimation.getCurrentValue();
            }
            if (this.radiusAnimation !== null && !this.radiusAnimation.isFinished()) {
                this.radiusAnimation.update(deltaSeconds);
                this.controls.thirdPersonCamera.radius = this.radiusAnimation.getCurrentValue();
            }

            this.controls.update(deltaSeconds);

            this.starMap.update(this.controls.getActiveCamera());

            // update pathfinder
            const pathfinderMaxIterations = 50_000;
            const pathfinderStepsPerFrame = 10;
            for (let i = 0; i < pathfinderStepsPerFrame; i++) {
                if (!this.stellarPathfinder.hasBeenInit()) {
                    break;
                }
                if (this.stellarPathfinder.hasFoundPath()) {
                    break;
                }
                if (this.stellarPathfinder.getNbIterations() >= pathfinderMaxIterations) {
                    break;
                }

                this.stellarPathfinder.update();

                if (this.stellarPathfinder.hasFoundPath()) {
                    this.soundPlayer.playNow("itinerary_computed");
                    const path = this.stellarPathfinder.getPath();
                    if (!path.success) {
                        await alertModal(path.error.message, this.soundPlayer, this.t);
                        continue;
                    }

                    const parsedItinerary = ItinerarySchema.safeParse(path.value);
                    if (parsedItinerary.success) {
                        this.drawCurrentItinerary(parsedItinerary.data);
                        this.player.currentItinerary = parsedItinerary.data;
                    } else {
                        this.notificationManager.create(
                            "general",
                            "error",
                            `Failed to parse itinerary: ${parsedItinerary.error.message}`,
                            5000,
                        );
                        this.player.currentItinerary = null;
                    }

                    const nextDestination = path.value[1];

                    if (nextDestination !== undefined) {
                        this.onTargetSetObservable.notifyObservers(nextDestination);
                    }
                } else if (this.stellarPathfinder.getNbIterations() >= pathfinderMaxIterations) {
                    this.notificationManager.create(
                        "general",
                        "error",
                        `Could not find a path to the target system after ${pathfinderMaxIterations} iterations`,
                        5000,
                    );
                }
            }

            if (this.stellarPathfinder.hasBeenInit() && !this.stellarPathfinder.hasFoundPath()) {
                this.starMapUI.shortHandUIPlotItineraryButton.classList.add("loading");
            } else {
                this.starMapUI.shortHandUIPlotItineraryButton.classList.remove("loading");
            }
        });

        this.scene.onAfterRenderObservable.add(() => {
            const activeCamera = this.scene.activeCamera;
            if (activeCamera === null) {
                throw new Error("No active camera!");
            }
            this.starMapUI.update(activeCamera.globalPosition);
        });

        window.StarMap = this;
    }

    private getGreasedLinePointsFromSystems(systems: DeepReadonly<Array<StarSystemCoordinates>>): Array<Vector3> {
        if (systems.length < 2) {
            return [];
        }
        const points = systems.map((coordinates) => {
            return wrapVector3(this.universeBackend.getSystemGalacticPosition(coordinates));
        });

        return GreasedLineTools.SegmentizeLineBySegmentCount(points, points.length - 1);
    }

    private drawCurrentItinerary(path: DeepReadonly<Itinerary>): void {
        if (this.currentItineraryLine !== null) {
            this.currentItineraryLine.dispose(undefined, true);
        }
        const points = this.getGreasedLinePointsFromSystems(path);
        this.currentItineraryLine = CreateGreasedLine(
            "CurrentItineraryLine",
            { points },
            {
                color: Color3.FromHexString("#003f9f"),
                width: 0.07,
                colorMode: GreasedLineMeshColorMode.COLOR_MODE_SET,
            },
            this.scene,
        );
    }

    private drawVisitedSystems(path: DeepReadonly<Array<StarSystemCoordinates>>): void {
        if (this.visitedSystemsLines !== null) {
            this.visitedSystemsLines.dispose(undefined, true);
            this.visitedSystemsLines = null;
        }
        const { points, widths } = getGreasedLinePathFromSystemSegments(path, (system) =>
            this.universeBackend.getSystemGalacticPosition(system),
        );
        const totalLength = GreasedLineTools.GetLineLength(points);
        if (totalLength <= 0) {
            return;
        }

        this.visitedSystemsLines = CreateGreasedLine(
            "VisitedSystemsLines",
            { points, widths },
            {
                useDash: true,
                dashCount: 2 * totalLength,
                dashRatio: 0.3,
                color: Color3.FromHexString("#9a9a9a"),
                width: 0.05,
                colorMode: GreasedLineMeshColorMode.COLOR_MODE_SET,
            },
            this.scene,
        );
    }

    public setFadeDurations(fadeInDurationMs: number, fadeOutDurationMs: number): void {
        this.starMap.setFadeDurations(fadeInDurationMs, fadeOutDurationMs);
    }

    public setCurrentStarSystem(starSystemCoordinates: StarSystemCoordinates, skipAnimation: boolean): void {
        this.currentSystemCoordinates = starSystemCoordinates;
        this.selectedSystemCoordinates = starSystemCoordinates;

        this.starMapUI.setCurrentSystem(starSystemCoordinates);
        this.focusOnCurrentSystem(skipAnimation);
    }

    public focusOnCurrentSystem(skipAnimation: boolean): void {
        if (this.currentSystemCoordinates === null) {
            console.warn("No current system seed!");
            return;
        }
        this.focusOnSystem(this.currentSystemCoordinates, skipAnimation);
    }

    public focusOnSystem(starSystemCoordinates: StarSystemCoordinates, skipAnimation: boolean): void {
        const starSystemPosition = wrapVector3(this.universeBackend.getSystemGalacticPosition(starSystemCoordinates));

        const cameraDir = this.controls.thirdPersonCamera.getDirection(
            Vector3.Forward(this.scene.useRightHandedSystem),
        );

        const cameraToStarDir = starSystemPosition.subtract(this.controls.thirdPersonCamera.globalPosition).normalize();
        const animationDurationSeconds = seconds(1);

        if (skipAnimation) {
            lookAt(this.controls.getTransform(), starSystemPosition, this.scene.useRightHandedSystem);
            this.controls.getTransform().computeWorldMatrix(true);
        } else {
            const initialRotation = this.controls.getTransform().rotationQuaternion?.clone() ?? Quaternion.Identity();
            const deltaRotation = Quaternion.FromUnitVectorsToRef(cameraDir, cameraToStarDir, Quaternion.Identity());
            const finalRotation = deltaRotation.multiply(initialRotation);

            this.rotationAnimation = CustomAnimation.FromTo(
                initialRotation,
                finalRotation,
                (a, b, t) => Quaternion.Slerp(a, b, t),
                animationDurationSeconds,
                { easing: easeInOutQuadratic },
            );
        }

        const transformToStarDir = starSystemPosition
            .subtract(this.controls.getTransform().getAbsolutePosition())
            .normalize();
        const distance = starSystemPosition.subtract(this.controls.getTransform().getAbsolutePosition()).length();
        const targetPosition = this.controls
            .getTransform()
            .getAbsolutePosition()
            .add(transformToStarDir.scaleInPlace(distance));

        // if the transform is already in the right position, do not animate
        if (skipAnimation) {
            this.controls.getTransform().position = targetPosition;
        } else if (targetPosition.subtract(this.controls.getTransform().getAbsolutePosition()).lengthSquared() > 0.1) {
            this.translationAnimation = CustomAnimation.FromTo(
                this.controls.getTransform().position.clone(),
                targetPosition,
                (a, b, t) => Vector3.Lerp(a, b, t),
                animationDurationSeconds,
                { easing: easeInOutQuadratic },
            );
        }

        const targetRadius = meters(10);
        if (skipAnimation) {
            this.controls.thirdPersonCamera.radius = targetRadius;
        } else {
            this.radiusAnimation = CustomAnimation.FromTo(
                meters(this.controls.thirdPersonCamera.radius),
                targetRadius,
                lerp,
                animationDurationSeconds,
                { easing: easeInOutQuadratic },
            );
        }

        this.selectedSystemCoordinates = starSystemCoordinates;
        const starSystemModel = this.universeBackend.getSystemContentModelAt(starSystemCoordinates);
        if (starSystemModel === null) {
            throw new Error(
                `Could not find star system model for coordinates ${JSON.stringify(starSystemCoordinates)}`,
            );
        }
        this.starMapUI.setSelectedSystem(starSystemModel, this.currentSystemCoordinates);
        this.starMapUI.setHoveredSystem(null);
    }

    public render(): void {
        this.scene.render();
    }

    public attachControl(): void {
        this.scene.attachControl();
        this.starMapUI.htmlRoot.classList.remove("hidden");
        if (this.player.currentItinerary !== null) {
            this.drawCurrentItinerary(this.player.currentItinerary);
        } else if (this.currentItineraryLine !== null) {
            this.currentItineraryLine.dispose(undefined, true);
            this.currentItineraryLine = null;
        }
        if (this.player.visitedSystemHistory.length > 1) {
            this.drawVisitedSystems(this.player.visitedSystemHistory);
        } else if (this.visitedSystemsLines !== null) {
            this.visitedSystemsLines.dispose(undefined, true);
            this.visitedSystemsLines = null;
        }
    }

    public detachControl(): void {
        this.scene.detachControl();
        this.starMapUI.htmlRoot.classList.add("hidden");
    }

    public getMainScene(): Scene {
        return this.scene;
    }
}
