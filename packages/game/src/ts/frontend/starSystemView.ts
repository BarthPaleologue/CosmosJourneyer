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

import "@babylonjs/core/Lights/Clustered/clusteredLightingSceneComponent";
import "@babylonjs/core/Loading/loadingScreen";

import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Quaternion, Space, Vector3 } from "@babylonjs/core/Maths/math";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Observable } from "@babylonjs/core/Misc/observable";
import { PhysicsRaycastResult } from "@babylonjs/core/Physics/physicsRaycastResult";
import type { PhysicsEngineV2 } from "@babylonjs/core/Physics/v2";
import type { Scene } from "@babylonjs/core/scene";
import { AxisComposite } from "@brianchirls/game-input/browser";
import DPadComposite from "@brianchirls/game-input/controls/DPadComposite";
import { lightYears, meters, metersToLightYears, seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";
import { err, ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import { starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import type { StarSystemCoordinates, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import type { EncyclopaediaGalactica } from "@/backend/encyclopaedia/encyclopaediaGalactica";
import type {
    AtStationCoordinates,
    RelativeCoordinates,
    UniverseCoordinates,
} from "@/backend/save/universeCoordinates";
import type { StarSystemContentModel, UniverseBackend } from "@/backend/universe/universeBackend";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import type { ModuleAssets } from "@/frontend/assets/moduleAssets";
import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import { AudioMasks } from "@/frontend/audio/audioMasks";
import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import type { ITts } from "@/frontend/audio/tts";
import { CharacterControls } from "@/frontend/controls/characterControls/characterControls";
import { CharacterInputs } from "@/frontend/controls/characterControls/characterControlsInputs";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { DefaultControlsInputs } from "@/frontend/controls/defaultControls/defaultControlsInputs";
import { wrapVector3 } from "@/frontend/helpers/algebra";
import { ClusteredLightingSystem } from "@/frontend/helpers/clusteredLightingSystem";
import type { ClusteredLightingRegion } from "@/frontend/helpers/clusteredLightingSystem";
import { getNeighborStarSystemCoordinates } from "@/frontend/helpers/getNeighborStarSystems";
import { axisCompositeToString, dPadCompositeToString } from "@/frontend/helpers/inputControlsString";
import { positionNearObject, positionNearObjectBrightSide } from "@/frontend/helpers/positionNearObject";
import { alignRotationToRef } from "@/frontend/helpers/rotation";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { getRotationQuaternion, lookAt, setRotationQuaternion } from "@/frontend/helpers/transform";
import { StarSystemInputs } from "@/frontend/inputs/starSystemInputs";
import { generateSightseeingMissions } from "@/frontend/missions/generateSightSeeingMissions";
import type { Mission } from "@/frontend/missions/mission";
import type { MissionContext } from "@/frontend/missions/missionContext";
import { PostProcessManager } from "@/frontend/postProcesses/postProcessManager";
import { ShipControls } from "@/frontend/spaceship/shipControls";
import { Spaceship } from "@/frontend/spaceship/spaceship";
import { SpaceShipControlsInputs } from "@/frontend/spaceship/spaceShipControlsInputs";
import type { Target } from "@/frontend/targeting/target";
import { TargetingSystem } from "@/frontend/targeting/targetingSystem";
import { alertModal, radialChoiceModal } from "@/frontend/ui/dialogModal";
import { SpaceShipLayer } from "@/frontend/ui/spaceShipLayer";
import { SpaceStationLayer } from "@/frontend/ui/spaceStation/spaceStationLayer";
import { TargetCursorLayer } from "@/frontend/ui/targeting/targetCursorLayer";
import type { Transformable } from "@/frontend/universe/architecture/transformable";
import { AxisRenderer } from "@/frontend/universe/axisRenderer";
import { OrbitRenderer } from "@/frontend/universe/orbitRenderer";
import type { ITerrainSystem } from "@/frontend/universe/planets/telluricPlanet/terrain/system/terrainSystem";
import { StarSystemController } from "@/frontend/universe/starSystemController";
import { StarSystemLoader } from "@/frontend/universe/starSystemLoader";
import { BlackHole } from "@/frontend/universe/stellarObjects/blackHole/blackHole";
import { NeutronStar } from "@/frontend/universe/stellarObjects/neutronStar/neutronStar";
import type { SystemTarget } from "@/frontend/universe/systemTarget";
import type { View } from "@/frontend/view";

import { getGlobalKeyboardLayoutMap } from "@/utils/keyboardAPI";

import type { EntityMissionGenerator } from "@/modules/missions";
import { CollisionMask, Settings } from "@/settings";

import type { Controls } from "./controls";
import { HumanoidAvatar } from "./controls/characterControls/humanoidAvatar";
import { CustomAnimation } from "./helpers/animations/customAnimation";
import { easeInOutCubic } from "./helpers/animations/interpolations";
import { DepthRendererManager } from "./helpers/depthRendererManager";
import { setCollisionsEnabled } from "./helpers/havok";
import { InteractionSystem } from "./inputs/interaction/interactionSystem";
import type { Player } from "./player/player";
import { isScannerInRange, toScannableObject } from "./spaceship/components/discoveryScanner";
import type { SystemEntityLoader } from "./systemEntity/systemEntityLoader";
import type { SystemEntityProcessors } from "./systemEntity/systemEntityProcessors";
import {
    createSpaceshipTarget,
    createSystemTarget,
    createVehicleTarget,
    getMissionKnownTargets,
    getSystemTargets,
} from "./targeting/createTargets";
import type { SystemEntityTargetFactory } from "./targeting/createTargets";
import { createDefaultTargetContact, createTargetContact, TargetAcquisition } from "./targeting/targetContact";
import { InteractionLayer } from "./ui/interactionLayer";
import type { INotificationManager } from "./ui/notificationManager";
import { CreateLinesHelper } from "./universe/lineRendering";
import { LandingPadSize } from "./universe/orbitalFacility/landingPadProvider";
import { VehicleControls } from "./vehicle/vehicleControls";
import { VehicleInputs } from "./vehicle/vehicleControlsInputs";
import { createWolfMk2 } from "./vehicle/wolfMk2";

// register cosmos journeyer as part of window object
declare global {
    interface Window {
        StarSystemView: StarSystemView;
    }
}

/**
 * The star system view is the part of Cosmos Journeyer responsible to display the current star system, along with the
 * player's spaceship, character and GUI. It also handles the loading of the star system and its initialization.
 * While the player may travel to another star system, the star system view stays the same, only the star system controller changes.
 */
export class StarSystemView implements View {
    readonly targetingSystem = new TargetingSystem();

    /**
     * The HTML GUI used to display orbital objects cursors and information when targeted.
     */
    readonly targetCursorLayer: TargetCursorLayer;

    /**
     * The HTML UI responsible for the name of the closest orbital object, the velocity of the spaceship and the target helper radar.
     */
    readonly spaceShipLayer: SpaceShipLayer;

    /**
     * The HTML UI responsible for the interaction with space stations
     */
    readonly spaceStationLayer: SpaceStationLayer;

    private isUiEnabled = true;

    private readonly player: Player;

    private readonly encyclopaedia: EncyclopaediaGalactica;

    private readonly universeBackend: UniverseBackend;

    /**
     * The BabylonJS scene, upgraded with some helper methods and properties
     */
    readonly scene: Scene;

    private activeControls: Controls | null = null;

    private readonly physicsEngine: PhysicsEngineV2;

    /**
     * The default controls are used for debug purposes. They allow to move freely between orbital objects without speed limitations.
     */
    private defaultControls: DefaultControls | null = null;

    /**
     * The spaceship controls are used to control the spaceship. They allow to move the spaceship and to enable the warp drive.
     */
    private spaceshipControls: ShipControls | null = null;

    /**
     * The character controls are used to control the character when out of the spaceship. They allow to move the character.
     */
    private characterControls: CharacterControls | null = null;

    private readonly vehicleControls: VehicleControls;

    /**
     * A debug helper to display the orbits of the orbital objects
     */
    private readonly orbitRenderer: OrbitRenderer = new OrbitRenderer(CreateLinesHelper);

    /**
     * A debug helper to display the axes of the orbital objects
     */
    private readonly axisRenderer: AxisRenderer = new AxisRenderer(CreateLinesHelper);

    /**
     * The controller of the current star system. This controller is unique per star system and is destroyed when the star system is changed.
     */
    private starSystem: StarSystemController | null = null;

    private readonly entityLightingRegions = new Set<ClusteredLightingRegion>();

    /**
     * The star system loader used to load the star system. It is constant for the whole game.
     */
    readonly loader: StarSystemLoader = new StarSystemLoader();

    private readonly systemEntityLoader: SystemEntityLoader;

    private readonly systemEntityProcessors: SystemEntityProcessors;

    /** The system used to generate surface chunks for telluric planets. It is constant for the whole game. */
    private readonly terrainSystem: ITerrainSystem;

    /**
     * An observable that notifies when the star system is initialized.
     * This is when the current star system becomes playable and the post processes are initialized.
     */
    readonly onInitStarSystem = new Observable<void>();

    /**
     * An observable that notifies when the player is about to jump to another star system.
     */
    readonly onBeforeJump = new Observable<void>();

    /**
     * An observable that notifies when the player has jumped to another star system.
     */
    readonly onAfterJump = new Observable<void>();

    /**
     * A lock to prevent multiple executions of the jump to system action
     */
    private jumpLock = false;

    /**
     * Whether the star system is currently loading or not
     */
    private _isLoadingSystem = false;

    readonly onNewDiscovery = new Observable<UniverseObjectId>();

    readonly postProcessManager: PostProcessManager;

    private keyboardLayoutMap = new Map<string, string>();

    private readonly soundPlayer: ISoundPlayer;
    private readonly tts: ITts;
    private readonly notificationManager: INotificationManager;

    private readonly interactionSystem: InteractionSystem;
    private readonly interactionLayer: InteractionLayer;

    private readonly assets: RenderingAssets;
    private readonly moduleAssets: ModuleAssets;

    private readonly progressMonitor: ILoadingProgressMonitor;

    private readonly depthRendererManager: DepthRendererManager;

    private readonly clusteredLightingSystem: ClusteredLightingSystem;

    private readonly t: TFunction;

    /**
     * Creates an empty star system view with a scene, a gui and a physics engine
     * To fill it with a star system, use `loadStarSystem` and then `initStarSystem`
     * @param scene The scene instance
     * @param player The player object shared with the rest of the game
     * @param engine The BabylonJS engine
     * @param physicsEngine The physics engine V2 instance
     * @param encyclopaedia The encyclopaedia manager
     * @param universeBackend The universe backend
     * @param systemEntityLoader Loads runtime content for system entities.
     * @param systemEntityProcessors Handles render and gameplay behavior for entities.
     * @param missionGenerators Mission offers by target content type.
     * @param soundPlayer The sound player
     * @param tts The text-to-speech system
     * @param notificationManager The notification manager
     * @param assets The rendering assets
     * @param moduleAssets The assets loaded for game modules
     * @param terrainSystem The system used to generate surface chunks for telluric planets
     * @param t Translation function for player-facing text.
     * @param progressMonitor The loading progress monitor to report star system loading progress
     */
    constructor(
        scene: Scene,
        player: Player,
        engine: AbstractEngine,
        physicsEngine: PhysicsEngineV2,
        encyclopaedia: EncyclopaediaGalactica,
        universeBackend: UniverseBackend,
        systemEntityLoader: SystemEntityLoader,
        systemEntityProcessors: SystemEntityProcessors,
        missionGenerators: ReadonlyMap<string, EntityMissionGenerator>,
        soundPlayer: ISoundPlayer,
        tts: ITts,
        notificationManager: INotificationManager,
        assets: RenderingAssets,
        moduleAssets: ModuleAssets,
        terrainSystem: ITerrainSystem,
        t: TFunction,
        progressMonitor: ILoadingProgressMonitor,
    ) {
        this.player = player;
        this.encyclopaedia = encyclopaedia;
        this.universeBackend = universeBackend;
        this.systemEntityLoader = systemEntityLoader;
        this.systemEntityProcessors = systemEntityProcessors;

        this.scene = scene;
        this.scene.skipPointerMovePicking = true;
        this.scene.autoClear = false;
        this.clusteredLightingSystem = new ClusteredLightingSystem(this.scene);

        this.physicsEngine = physicsEngine;

        this.soundPlayer = soundPlayer;
        this.tts = tts;
        this.notificationManager = notificationManager;
        this.assets = assets;
        this.moduleAssets = moduleAssets;
        this.terrainSystem = terrainSystem;
        this.progressMonitor = progressMonitor;

        this.t = t;

        this.interactionSystem = new InteractionSystem(
            CollisionMask.INTERACTIVE,
            scene,
            async (interactions) => {
                if (interactions.length === 0) {
                    return null;
                }

                const hasPointerLock = engine.isPointerLock;
                const activeCamera = scene.activeCamera;
                if (hasPointerLock) {
                    activeCamera?.detachControl();
                }
                const choice = await radialChoiceModal(
                    interactions,
                    (interaction) => interaction.label,
                    soundPlayer,
                    hasPointerLock ? { useVirtualCursor: true } : undefined,
                );
                if (hasPointerLock) {
                    activeCamera?.attachControl(true);
                }
                return choice;
            },
            this.t,
        );

        this.interactionLayer = new InteractionLayer(this.interactionSystem, this.keyboardLayoutMap);
        document.body.appendChild(this.interactionLayer.root);

        this.vehicleControls = new VehicleControls(scene);

        void getGlobalKeyboardLayoutMap().then((keyboardLayoutMap) => {
            this.keyboardLayoutMap = keyboardLayoutMap ?? new Map<string, string>();
        });

        StarSystemInputs.map.toggleUi.on("complete", () => {
            this.isUiEnabled = !this.isUiEnabled;
            this.notificationManager.setVisible(this.isUiEnabled);
            this.soundPlayer.playNow("click");
        });

        StarSystemInputs.map.toggleOrbitsAndAxis.on("complete", () => {
            const enabled = !this.orbitRenderer.isVisible();
            if (enabled) {
                this.soundPlayer.playNow("enable_orbit_display");
            } else {
                this.soundPlayer.playNow("disable_orbit_display");
            }
            this.orbitRenderer.setVisibility(enabled);
            this.axisRenderer.setVisibility(enabled);
        });

        StarSystemInputs.map.cycleViews.on("complete", async () => {
            if (this.activeControls === this.getSpaceshipControls()) {
                await this.switchToDefaultControls(true);
            } else if (this.activeControls === this.getDefaultControls()) {
                await this.switchToSpaceshipControls();
            }
        });

        StarSystemInputs.map.setTarget.on("complete", () => {
            const hoveredTarget = this.targetCursorLayer.getHoveredTarget();
            if (hoveredTarget !== null) {
                this.setTarget(hoveredTarget);
            }
        });

        StarSystemInputs.map.jumpToSystem.on("complete", () => {
            const target = this.getSelectedSystemTarget();
            if (target === null) {
                return;
            }

            void this.jumpToSystem(target);
        });

        StarSystemInputs.map.toggleSpaceShipCharacter.on("complete", async () => {
            const characterControls = this.getCharacterControls();
            const shipControls = this.getSpaceshipControls();
            const spaceship = shipControls.getSpaceship();

            if (this.activeControls === shipControls) {
                if (!spaceship.isLanded()) {
                    this.notificationManager.create("spaceship", "error", this.t("notifications:mustBeLanded"), 3000);
                    return;
                }

                characterControls.getTransform().setEnabled(true);
                CharacterInputs.setEnabled(true);

                const shipPosition = spaceship.getTransform().getAbsolutePosition();
                const nearestPlanet = this.getStarSystem().getNearestCelestialBody(shipPosition);

                const shipForward = shipControls.getTransform().forward;

                const up = shipPosition.subtract(nearestPlanet.getTransform().getAbsolutePosition()).normalize();

                const left = Vector3.Cross(Vector3.Up(), up).normalize();

                const desiredSpawnPosition = shipPosition.add(shipForward.scale(20)).add(left.scale(10));

                characterControls
                    .getTransform()
                    .setAbsolutePosition(this.getGroundedAvatarSpawnPosition(desiredSpawnPosition, up));
                characterControls.avatar.aggregate.body.setLinearVelocity(Vector3.Zero());
                setCollisionsEnabled(characterControls.avatar.aggregate, true);

                lookAt(characterControls.getTransform(), shipPosition, scene.useRightHandedSystem);
                characterControls.getTransform().rotate(Vector3.Up(), Math.PI, Space.LOCAL);

                SpaceShipControlsInputs.setEnabled(false);
                this.spaceShipLayer.setVisibility(false);

                await this.setActiveControls(characterControls);

                spaceship.soundInstances.acceleratingWarpDrive.setVolume(0);
                spaceship.soundInstances.deceleratingWarpDrive.setVolume(0);

                const spawnPosition = shipPosition.add(up.scale(10).add(left.scale(20)));
                const spawnRotation = Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up, new Quaternion());

                const roverResult = createWolfMk2(this.assets, this.scene, spawnPosition, spawnRotation);
                if (!roverResult.success) {
                    await alertModal(
                        `Could not create Wolf Mk2 because ${roverResult.error}`,
                        this.soundPlayer,
                        this.t,
                    );
                    return;
                }

                const rover = roverResult.value;
                rover.brake();
                this.vehicleControls.setVehicle(rover);
                this.targetingSystem.addContacts([
                    createTargetContact(createVehicleTarget(rover), TargetAcquisition.KNOWN),
                ]);

                this.starSystem?.stellarLightSystem.addShadowCasters(rover.allMeshes);

                this.interactionSystem.register({
                    getPhysicsAggregate: () => rover.frame,
                    getInteractions: () => [
                        {
                            label: this.t("interactions:drive", { vehicle: "Wolf Mk2" }),
                            perform: async (): Promise<void> => {
                                await this.switchToVehicleControls();
                            },
                        },
                    ],
                });

                for (const door of rover.doors) {
                    this.interactionSystem.register(door);
                }
            } else if (this.getActiveControls() === this.vehicleControls) {
                characterControls.getTransform().setEnabled(true);
                CharacterInputs.setEnabled(true);
                this.vehicleControls.getVehicle()?.brake();
                VehicleInputs.setEnabled(false);

                const vehicleTransform = this.vehicleControls.getTransform();
                const vehiclePosition = vehicleTransform.getAbsolutePosition();
                const nearestPlanet = this.getStarSystem().getNearestCelestialBody(vehiclePosition);
                const up = vehiclePosition.subtract(nearestPlanet.getTransform().getAbsolutePosition()).normalize();

                characterControls
                    .getTransform()
                    .setAbsolutePosition(
                        this.getGroundedAvatarSpawnPosition(
                            vehiclePosition.add(vehicleTransform.forward.scale(10)),
                            up,
                        ),
                    );
                characterControls.avatar.aggregate.body.setLinearVelocity(Vector3.Zero());
                setCollisionsEnabled(characterControls.avatar.aggregate, true);

                await this.setActiveControls(characterControls);
            }
        });

        this.depthRendererManager = new DepthRendererManager(this.scene);
        this.postProcessManager = new PostProcessManager(this.depthRendererManager, this.scene);

        this.scene.onBeforeRenderObservable.add(() => {
            const deltaSeconds = seconds(getDeltaSeconds(engine) * Settings.TIME_MULTIPLIER);
            this.updateBeforeRender(deltaSeconds);
        });

        this.scene.onBeforeCameraRenderObservable.add((camera) => {
            this.depthRendererManager.setActiveCamera(camera);
        });

        this.spaceStationLayer = new SpaceStationLayer(
            this.player,
            this.encyclopaedia,
            this.universeBackend,
            this.systemEntityProcessors.discoveryCategories,
            (stationId) =>
                generateSightseeingMissions(
                    stationId,
                    this.universeBackend,
                    this.player,
                    missionGenerators,
                    Date.now(),
                ),
            this.soundPlayer,
            this.notificationManager,
            this.t,
        );
        this.spaceStationLayer.setVisibility(false);
        this.spaceStationLayer.onTakeOffObservable.add(() => {
            this.getSpaceshipControls().takeOff();
        });

        this.targetCursorLayer = new TargetCursorLayer(this.targetingSystem, this.t);

        this.spaceShipLayer = new SpaceShipLayer(
            this.player,
            this.targetingSystem,
            this.universeBackend,
            soundPlayer,
            t,
        );
        this.spaceShipLayer.setVisibility(false);
        document.body.appendChild(this.spaceShipLayer.root);

        window.StarSystemView = this;
    }

    /**
     * Dispose the previous star system and incrementally loads the new star system. All the assets are instantiated but the system still need to be initialized
     * @param systemContentModel Model whose orbital objects and entities are loaded.
     * @returns The loaded star system controller, or an error if loading fails.
     */
    public async loadStarSystem(
        systemContentModel: DeepReadonly<StarSystemContentModel>,
    ): Promise<Result<StarSystemController, Error>> {
        if (this._isLoadingSystem) {
            return err(new Error("Cannot load a new star system while the current one is loading"));
        }
        this._isLoadingSystem = true;

        if (this.starSystem !== null) {
            for (const region of this.entityLightingRegions) {
                this.clusteredLightingSystem.unregisterRegion(region);
            }
            this.entityLightingRegions.clear();

            this.spaceshipControls?.reset();
            this.terrainSystem.reset();
            this.postProcessManager.reset();
            this.starSystem.dispose();
            this.targetingSystem.reset();
            this.spaceStationLayer.reset();
        }

        const starSystemResult = await StarSystemController.CreateAsync(
            systemContentModel.system,
            this.loader,
            systemContentModel.entities,
            this.systemEntityLoader,
            this.terrainSystem,
            this.assets,
            this.moduleAssets,
            this.depthRendererManager,
            this.scene,
            this.progressMonitor,
            this.systemEntityProcessors,
        );

        if (!starSystemResult.success) {
            this._isLoadingSystem = false;
            return starSystemResult;
        }

        this.starSystem = starSystemResult.value;

        const shipMesh = this.spaceshipControls?.getSpaceship();
        if (shipMesh !== undefined) {
            this.starSystem.stellarLightSystem.addShadowCaster(shipMesh.getTransform());
        }

        const characterRoot = this.characterControls?.avatar.instance.root;
        if (characterRoot !== undefined) {
            this.starSystem.stellarLightSystem.addShadowCaster(characterRoot);
        }

        const systemEntities = this.starSystem.getSystemEntities();
        const systemEntityShadowCasters = systemEntities.flatMap((entity) =>
            this.systemEntityProcessors.shadowCasters.dispatch(entity),
        );
        this.starSystem.stellarLightSystem.addShadowCasters(systemEntityShadowCasters);

        for (const entity of systemEntities) {
            const region = this.systemEntityProcessors.lightingRegions.dispatch(entity);
            if (region === null) {
                continue;
            }

            this.clusteredLightingSystem.registerRegion(region);
            this.entityLightingRegions.add(region);
        }

        return ok(this.starSystem);
    }

    /**
     * Initializes the star system. It initializes the positions of the orbital objects, the UI and the post processes
     * As it initializes the post processes using `initPostProcesses`, it returns a promise that resolves when the post processes are initialized.
     * @param timestampSeconds Simulation time in seconds used to initialize orbital positions.
     */
    public initStarSystem(timestampSeconds: Seconds): void {
        const starSystem = this.getStarSystem();
        starSystem.initPositions(2, timestampSeconds);

        const spaceship = this.getSpaceshipControls().getSpaceship();

        const scene = this.scene;

        this.postProcessManager.addCelestialBodies(starSystem.getCelestialBodies(), starSystem.stellarLightSystem, [
            starSystem.starFieldBox.mesh,
            ...spaceship.getMainThrusters().map((thruster) => thruster.exhaust.getProxyMesh()),
        ]);

        const systemEntities = starSystem.getSystemEntities();
        const sphereOccluders = systemEntities.flatMap((entity) =>
            this.systemEntityProcessors.sphereOccluders.dispatch(entity),
        );
        for (const sphereOccluder of sphereOccluders) {
            this.postProcessManager.sphereShadows.addShadowCaster(sphereOccluder);
        }

        const currentJumpRange = spaceship.getInternals().getWarpDrive()?.rangeLY ?? lightYears(0);
        for (const neighbor of getNeighborStarSystemCoordinates(
            starSystem.model.coordinates,
            lightYears(Math.min(currentJumpRange, Settings.VISIBLE_NEIGHBORHOOD_MAX_RADIUS_LY)),
            this.universeBackend,
        )) {
            starSystem.addSystemTarget(neighbor.coordinates, this.universeBackend);
        }

        this.initTargetingSystem(
            this.targetingSystem,
            starSystem,
            (entity) => this.systemEntityProcessors.targeting.dispatch(entity),
            spaceship,
        );

        const orbitalObjects = [...starSystem.getKeplerianObjects()];

        this.orbitRenderer.setOrbitalObjects(orbitalObjects, scene);
        this.axisRenderer.setOrbitalObjects(orbitalObjects, scene);

        const celestialBodies = starSystem.getCelestialBodies();

        const firstBody = celestialBodies[0];
        if (firstBody === undefined) {
            throw new Error("No bodies in star system");
        }

        const activeControls = this.activeControls;
        if (activeControls === null) {
            console.warn("No active controls!");
            return;
        }

        let controllerDistanceFactor = 4;
        if (firstBody instanceof BlackHole) {
            controllerDistanceFactor = 50;
        } else if (firstBody instanceof NeutronStar) {
            controllerDistanceFactor = 100_000;
        }

        const previousSystem = this.player.visitedSystemHistory.at(-1);
        if (previousSystem === undefined) {
            positionNearObjectBrightSide(activeControls, firstBody, starSystem, controllerDistanceFactor);
        } else {
            // place player in the direction of the previous system (where we came from)
            const currentSystemPosition = wrapVector3(
                this.universeBackend.getSystemGalacticPosition(starSystem.model.coordinates),
            );
            const previousSystemPosition = wrapVector3(this.universeBackend.getSystemGalacticPosition(previousSystem));

            // compute direction from previous system to current system
            const placementDirection = previousSystemPosition.subtract(currentSystemPosition).normalize();
            Vector3.TransformCoordinatesToRef(
                placementDirection,
                starSystem.getReferencePlaneRotation(),
                placementDirection,
            );

            // offset the player from the first body
            const positionOffset = placementDirection.scale(controllerDistanceFactor * firstBody.getBoundingRadius());
            activeControls
                .getTransform()
                .setAbsolutePosition(firstBody.getTransform().getAbsolutePosition().add(positionOffset));

            // look at the first body
            lookAt(
                activeControls.getTransform(),
                firstBody.getTransform().getAbsolutePosition(),
                this.scene.useRightHandedSystem,
            );
        }

        if (this.player.currentItinerary !== null) {
            const targetCoordinates = this.player.currentItinerary[1];
            if (starSystemCoordinatesEquals(starSystem.model.coordinates, targetCoordinates)) {
                const [, , nextDestination, ...remainingSystems] = this.player.currentItinerary;
                if (nextDestination === undefined) {
                    this.player.currentItinerary = null;
                } else {
                    this.player.currentItinerary = [targetCoordinates, nextDestination, ...remainingSystems];
                    this.setSystemAsTarget(nextDestination);
                }
            }
        }

        this.ensureCurrentSystemInHistory();
        this.onInitStarSystem.notifyObservers();
        this.scene.getEngine().loadingScreen.hideLoadingUI();

        this._isLoadingSystem = false;
    }

    public getCurrentUniverseCoordinates(
        transform: TransformNode,
        minimumDistanceRadiusRatio: number | null,
    ): RelativeCoordinates {
        const currentStarSystem = this.getStarSystem();

        const currentWorldPosition = transform.getAbsolutePosition();
        const currentWorldRotation = transform.absoluteRotationQuaternion;
        let isTooCloseToNearestObject = false;

        const nearestObject = currentStarSystem.getNearestSystemObject(currentWorldPosition);

        const universeObjectId: UniverseObjectId = {
            systemCoordinates: currentStarSystem.model.coordinates,
            idInSystem: nearestObject.id,
        };

        const nearestObjectInverseWorld = nearestObject.getTransform().computeWorldMatrix(true).clone().invert();
        const currentLocalPosition = Vector3.TransformCoordinates(currentWorldPosition, nearestObjectInverseWorld);

        if (minimumDistanceRadiusRatio !== null) {
            const distanceToNearestObject = currentLocalPosition.length();
            const minimumDistanceToNearestObject = nearestObject.getBoundingRadius() * minimumDistanceRadiusRatio;
            if (distanceToNearestObject < minimumDistanceToNearestObject) {
                currentLocalPosition.copyFromFloats(0, 0, nearestObject.getBoundingRadius() * 5.0);
                isTooCloseToNearestObject = true;
            }
        }

        const nearestObjectInverseRotation = nearestObject.getTransform().absoluteRotationQuaternion.clone().invert();

        const currentLocalRotation = currentWorldRotation.multiply(nearestObjectInverseRotation);
        if (isTooCloseToNearestObject) {
            const recoveryWorldPosition = Vector3.TransformCoordinates(
                currentLocalPosition,
                nearestObject.getTransform().getWorldMatrix(),
            );
            const targetForward = nearestObject
                .getTransform()
                .getAbsolutePosition()
                .subtract(recoveryWorldPosition)
                .normalize();
            const localForward = Vector3.Forward(transform.getScene().useRightHandedSystem);
            alignRotationToRef(currentWorldRotation, localForward, targetForward, currentLocalRotation);
            currentLocalRotation.multiplyInPlace(nearestObjectInverseRotation);
        }

        return {
            type: "relative",
            universeObjectId: universeObjectId,
            position: {
                x: currentLocalPosition.x,
                y: currentLocalPosition.y,
                z: currentLocalPosition.z,
            },
            rotation: {
                x: currentLocalRotation.x,
                y: currentLocalRotation.y,
                z: currentLocalRotation.z,
                w: currentLocalRotation.w,
            },
        };
    }

    public async loadLocation(location: UniverseCoordinates): Promise<void> {
        if (location.type === "relative") {
            await this.loadRelativeLocation(location);
        } else if (location.type === "atStation") {
            await this.loadAtStationLocation(location);
        }
    }

    private async loadRelativeLocation(location: RelativeCoordinates): Promise<void> {
        const controls = this.getActiveControls();
        if (controls === null) {
            console.warn("No controls!");
            return;
        }

        const playerTransform = controls.getTransform();
        const starSystem = this.getStarSystem();
        const nearestObject = starSystem.getSystemObjectById(location.universeObjectId.idInSystem);

        if (nearestObject === undefined) {
            const fallbackObject = starSystem.getStellarObjects()[0];
            positionNearObject(
                fallbackObject,
                new Vector3(0, 0, fallbackObject.getBoundingRadius() * 4),
                new Quaternion(0, 0, 0, 1),
                playerTransform,
            );

            await alertModal(
                "The object you are trying to spawn near to could not be found. You will spawn around the first stellar object of the system instead.",
                this.soundPlayer,
                this.t,
            );

            return;
        }

        positionNearObject(
            nearestObject,
            new Vector3(location.position.x, location.position.y, location.position.z),
            new Quaternion(location.rotation.x, location.rotation.y, location.rotation.z, location.rotation.w),
            playerTransform,
        );

        const distanceToObject = Vector3.Distance(
            playerTransform.getAbsolutePosition(),
            nearestObject.getTransform().getAbsolutePosition(),
        );
        const objectRadius = nearestObject.getBoundingRadius();

        if (distanceToObject < objectRadius * 1.1) {
            if (distanceToObject < 0.1) {
                playerTransform.setAbsolutePosition(
                    nearestObject
                        .getTransform()
                        .getAbsolutePosition()
                        .add(new Vector3(0, 0, objectRadius * 5.0)),
                );
            } else {
                const offset = playerTransform
                    .getAbsolutePosition()
                    .subtract(nearestObject.getTransform().getAbsolutePosition());
                playerTransform.setAbsolutePosition(
                    nearestObject
                        .getTransform()
                        .getAbsolutePosition()
                        .add(offset.scale((objectRadius * 1.1) / distanceToObject)),
                );
            }
        }

        this.targetingSystem.setTarget(nearestObject);
    }

    private async loadAtStationLocation(location: AtStationCoordinates): Promise<void> {
        const controls = this.getActiveControls();
        if (controls === null) {
            console.warn("No controls!");
            return;
        }

        const playerTransform = controls.getTransform();
        const starSystem = this.getStarSystem();
        const station = starSystem.getLandableFacilityById(location.universeObjectId.idInSystem);

        if (station === undefined) {
            const fallbackObject = starSystem.getStellarObjects()[0];

            positionNearObject(
                fallbackObject,
                new Vector3(0, 0, fallbackObject.getBoundingRadius() * 4),
                new Quaternion(0, 0, 0, 1),
                playerTransform,
            );

            await alertModal(
                "The space station you are trying to spawn at could not be found. You will spawn around the first stellar object of the system instead.",
                this.soundPlayer,
                this.t,
            );

            return;
        }

        const landingPad = station.getLandingPadProvider().handleLandingRequest({
            minimumPadSize: LandingPadSize.SMALL,
        });
        if (landingPad === null) {
            const fallbackObject = station;

            positionNearObject(
                fallbackObject,
                new Vector3(0, 0, fallbackObject.getBoundingRadius() * 4),
                new Quaternion(0, 0, 0, 1),
                playerTransform,
            );

            await alertModal(
                "There are no available pads at the space station you are trying to spawn at. You have been moved outside of the station instead.",
                this.soundPlayer,
                this.t,
            );

            return;
        }

        const shipControls = this.getSpaceshipControls();
        shipControls.spawnOnPad(station, landingPad);
        shipControls.syncCameraTransform();
    }

    private initTargetingSystem(
        targetingSystem: TargetingSystem,
        starSystem: StarSystemController,
        systemEntityTargetFactory: SystemEntityTargetFactory,
        spaceship: Spaceship,
    ): void {
        const systemTargets = getSystemTargets(starSystem, systemEntityTargetFactory);
        const shipTarget = createSpaceshipTarget(spaceship);

        targetingSystem.reset();
        targetingSystem.addContacts(systemTargets.map(createDefaultTargetContact));
        targetingSystem.addContacts([createTargetContact(shipTarget, TargetAcquisition.KNOWN)]);
    }

    /**
     * Instantiates the incoming player's spaceship before atomically replacing the current player and controls.
     * @param nextPlayer Player state whose spaceship and controls replace the current ones.
     */
    public async resetPlayer(nextPlayer: Player): Promise<void> {
        const spaceshipSerialized = nextPlayer.serializedSpaceships[0];
        if (spaceshipSerialized === undefined) {
            throw new Error("No spaceship serialized in player");
        }

        const spaceship = await Spaceship.Deserialize(
            spaceshipSerialized,
            nextPlayer.spareSpaceshipComponents,
            this.scene,
            this.assets,
            this.soundPlayer,
            this.physicsEngine,
        );

        this.postProcessManager.reset();

        const infiniteFarPlane = 0;
        const nearPlane = 0.1;

        if (this.defaultControls === null) {
            this.defaultControls = new DefaultControls(this.scene);
            this.defaultControls.speed = 0.2 * Settings.EARTH_RADIUS;
            this.defaultControls.getCameras().forEach((camera) => {
                camera.minZ = nearPlane;
                camera.maxZ = infiniteFarPlane;
            });
        }

        this.vehicleControls.getCameras().forEach((camera) => {
            camera.minZ = nearPlane;
            camera.maxZ = infiniteFarPlane;
        });

        if (nextPlayer !== this.player) {
            this.player.copyFrom(nextPlayer, this.universeBackend);
        }

        this.player.serializedSpaceships.shift();
        this.player.instancedSpaceships.push(spaceship);

        this.targetingSystem.addContacts([
            createTargetContact(createSpaceshipTarget(spaceship), TargetAcquisition.KNOWN),
        ]);

        this.interactionSystem.register({
            getPhysicsAggregate: () => spaceship.aggregate,
            getInteractions: () => {
                return [
                    {
                        label: this.t("interactions:pilot"),
                        perform: async (): Promise<void> => {
                            const shipControls = this.getSpaceshipControls();
                            const characterControls = this.getCharacterControls();

                            characterControls.getTransform().setEnabled(false);
                            CharacterInputs.setEnabled(false);

                            await this.setActiveControls(shipControls);

                            SpaceShipControlsInputs.setEnabled(true);
                            this.spaceShipLayer.setVisibility(true);

                            const vehicle = this.vehicleControls.getVehicle();
                            this.vehicleControls.setVehicle(null);
                            if (vehicle !== null) {
                                this.targetingSystem.removeTarget(vehicle);
                                vehicle.dispose();
                            }

                            if (spaceship.isLanded()) {
                                const bindings = SpaceShipControlsInputs.map.upDown.bindings;
                                const control = bindings[0]?.control;
                                if (!(control instanceof AxisComposite)) {
                                    throw new Error("Up down is not an axis composite");
                                }
                                this.notificationManager.create(
                                    "spaceship",
                                    "info",
                                    this.t("notifications:howToLiftOff", {
                                        bindingsString: axisCompositeToString(control, this.keyboardLayoutMap)[1]?.[1],
                                    }),
                                    5000,
                                );
                            }
                        },
                    },
                ];
            },
        });

        if (this.spaceshipControls === null) {
            this.spaceshipControls = new ShipControls(
                spaceship,
                this.scene,
                this.soundPlayer,
                this.tts,
                this.notificationManager,
                this.t,
            );
            this.spaceshipControls.getCameras().forEach((camera) => {
                camera.minZ = nearPlane;
                camera.maxZ = infiniteFarPlane;
            });
            this.clusteredLightingSystem.registerRegion(spaceship);
        } else {
            const oldSpaceship = this.spaceshipControls.getSpaceship();
            this.clusteredLightingSystem.unregisterRegion(oldSpaceship);
            this.spaceshipControls.reset();
            this.spaceshipControls.setSpaceship(spaceship);
            oldSpaceship.dispose(this.soundPlayer);
            this.clusteredLightingSystem.registerRegion(spaceship);
        }

        if (this.characterControls === null) {
            const humanoidInstance = this.assets.objects.humanoids.astronaut.spawn();
            if (humanoidInstance.success) {
                const humanoidAvatar = new HumanoidAvatar(humanoidInstance.value, this.physicsEngine, this.scene);
                setCollisionsEnabled(humanoidAvatar.aggregate, false);
                this.characterControls = new CharacterControls(humanoidAvatar, this.scene);
                this.characterControls.getTransform().setEnabled(false);
                this.characterControls.getCameras().forEach((camera) => {
                    camera.minZ = nearPlane;
                    camera.maxZ = infiniteFarPlane;
                });
                this.interactionSystem.enableForCamera(
                    this.characterControls.firstPersonCamera,
                    Settings.CHARACTER_FIRST_PERSON_INTERACTION_RANGE,
                );
                this.interactionSystem.enableForCamera(
                    this.characterControls.thirdPersonCamera,
                    Settings.CHARACTER_THIRD_PERSON_INTERACTION_RANGE,
                );
            } else {
                await alertModal(humanoidInstance.error, this.soundPlayer, this.t);
            }
        }

        await this.setActiveControls(this.spaceshipControls);
    }

    private getSelectedSystemTarget(): SystemTarget | null {
        const target = this.targetingSystem.getTarget();
        if (target === null) {
            return null;
        }

        return (
            this.getStarSystem()
                .getSystemTargets()
                .find((systemTarget) => systemTarget.getTransform() === target.getTransform()) ?? null
        );
    }

    private async jumpToSystem(target: SystemTarget): Promise<void> {
        const shipControls = this.getSpaceshipControls();
        const spaceship = shipControls.getSpaceship();
        const warpDrive = spaceship.getInternals().getWarpDrive();
        if (warpDrive === null) {
            return;
        }

        const starSystemCoordinates = target.systemCoordinates;
        const systemModel = this.universeBackend.getSystemContentModelAt(starSystemCoordinates);
        if (systemModel === null) {
            await alertModal(
                "System model not found for coordinates generated by getNeighborStarSystemCoordinates",
                this.soundPlayer,
                this.t,
            );
            return;
        }

        if (this.jumpLock) {
            return;
        }

        this.jumpLock = true;

        const currentSystemPosition = wrapVector3(
            this.universeBackend.getSystemGalacticPosition(this.getStarSystem().model.coordinates),
        );
        const targetSystemPosition = wrapVector3(
            this.universeBackend.getSystemGalacticPosition(target.systemCoordinates),
        );

        const distanceLY = lightYears(Vector3.Distance(currentSystemPosition, targetSystemPosition));
        const fuelForJump = warpDrive.getHyperJumpFuelConsumption(distanceLY);

        if (spaceship.getRemainingFuel() < fuelForJump) {
            this.notificationManager.create("spaceship", "error", this.t("notifications:notEnoughFuel"), 5000);
            this.jumpLock = false;
            return;
        }

        const currentForward = shipControls.getTransform().forward;
        const targetForward = target
            .getTransform()
            .getAbsolutePosition()
            .subtract(shipControls.getTransform().getAbsolutePosition())
            .normalize();

        const initialRotation = shipControls.getTransform().rotationQuaternion?.clone() ?? Quaternion.Identity();

        const deltaRotation = Quaternion.Identity();
        Quaternion.FromUnitVectorsToRef(currentForward, targetForward, deltaRotation);
        const { angle: rotationAngle } = deltaRotation.toAxisAngle();

        const finalRotation = deltaRotation.multiply(initialRotation);

        const rotationSpeed = Math.PI / 8;

        const rotationAnimation = CustomAnimation.FromTo(
            initialRotation,
            finalRotation,
            (from, to, progress) => Quaternion.Slerp(from, to, progress),
            seconds(rotationAngle / rotationSpeed),
            { easing: easeInOutCubic },
        );

        await new Promise<void>((resolve) => {
            const observer = this.scene.onBeforeRenderObservable.add(() => {
                rotationAnimation.update(getDeltaSeconds(this.scene.getEngine()));
                setRotationQuaternion(shipControls.getTransform(), rotationAnimation.getCurrentValue());
                if (rotationAnimation.isFinished()) {
                    observer.remove();
                    resolve();
                }
            });
        });

        this.onBeforeJump.notifyObservers();

        // then, initiate hyper space jump
        if (!warpDrive.isEnabled()) {
            spaceship.enableWarpDrive();
        }
        spaceship.hyperSpaceTunnel.setEnabled(true);
        spaceship.spaceDots.getTransform().setEnabled(false);
        spaceship.soundInstances.hyperSpace.setVolume(0.5);
        this.soundPlayer.setInstanceMask(AudioMasks.HYPER_SPACE);
        const observer = this.scene.onBeforeRenderObservable.add(() => {
            const deltaSeconds = getDeltaSeconds(this.scene.getEngine());
            spaceship.hyperSpaceTunnel.update(deltaSeconds);
            spaceship.spaceDots.update(deltaSeconds);
        });

        spaceship.burnFuel(fuelForJump);

        const starSystemResult = await this.loadStarSystem(systemModel);
        if (!starSystemResult.success) {
            console.error("There was an error while loading the system", starSystemResult.error);
            this.jumpLock = false;
            return;
        }

        this.scene.onBeforeRenderObservable.addOnce(() => {
            this.initStarSystem(seconds(Date.now() / 1000));

            spaceship.hyperSpaceTunnel.setEnabled(false);
            spaceship.spaceDots.getTransform().setEnabled(true);
            spaceship.soundInstances.hyperSpace.setVolume(0);

            spaceship.completeHyperspaceJump();

            this.soundPlayer.setInstanceMask(AudioMasks.STAR_SYSTEM_VIEW);
            observer.remove();
            this.jumpLock = false;

            this.onAfterJump.notifyObservers();
        });
    }

    private ensureCurrentSystemInHistory(): void {
        const currentCoordinates = this.getStarSystem().model.coordinates;
        const lastVisited = this.player.visitedSystemHistory.at(-1);
        if (lastVisited === undefined) {
            this.player.visitedSystemHistory.push(currentCoordinates);
            return;
        }
        if (!starSystemCoordinatesEquals(lastVisited, currentCoordinates)) {
            this.player.visitedSystemHistory.push(currentCoordinates);
        }
    }

    public isJumpingBetweenSystems(): boolean {
        return this.jumpLock;
    }

    public isLoadingSystem(): boolean {
        return this._isLoadingSystem;
    }

    private updateBeforeRender(deltaSeconds: Seconds): void {
        if (this._isLoadingSystem) {
            return;
        }

        const starSystem = this.getStarSystem();
        if (this.spaceshipControls === null) {
            throw new Error("Spaceship controls is null");
        }
        if (this.characterControls === null) {
            throw new Error("Character controls is null");
        }

        if (this.activeControls !== null && this.activeControls.getActiveCamera() !== this.scene.activeCamera) {
            this.scene.activeCamera?.detachControl();
            this.setActiveCamera(this.activeControls.getActiveCamera());
        }

        const lastCharacterGravity = starSystem.gravitySystem.getLastComputedForce(
            this.characterControls.avatar.aggregate.body,
        );
        if (lastCharacterGravity !== null && lastCharacterGravity.lengthSquared() > 0) {
            const characterUp = lastCharacterGravity.negate();
            const rotation = getRotationQuaternion(this.characterControls.avatar.getTransform());
            alignRotationToRef(rotation, Vector3.UpReadOnly, characterUp, rotation);
        }

        const activeControls = this.activeControls;
        if (activeControls === null) {
            console.warn("No active controls!");
            return;
        }

        this.terrainSystem.update();

        activeControls.update(deltaSeconds);

        starSystem.update(deltaSeconds, this.terrainSystem);

        if (activeControls === this.spaceshipControls) {
            this.spaceshipControls.syncThirdPersonCameraPosition();
        }

        this.clusteredLightingSystem.update(activeControls.getActiveCamera());

        const nearestOrbitalObject = starSystem.getNearestOrbitalObject(
            activeControls.getTransform().getAbsolutePosition(),
        );
        const nearestCelestialBody = starSystem.getNearestCelestialBody(
            activeControls.getTransform().getAbsolutePosition(),
        );

        this.postProcessManager.update(deltaSeconds);

        const spaceship = this.spaceshipControls.getSpaceship();
        spaceship.setNearestCelestialBody(nearestCelestialBody);
        spaceship.setClosestWalkableObject(nearestCelestialBody);

        const nearestObject = starSystem.getNearestSystemObject(spaceship.getTransform().getAbsolutePosition());
        spaceship.setNearestObject(
            nearestObject.id === nearestOrbitalObject.model.id
                ? { kind: "orbitalObject", object: nearestOrbitalObject }
                : { kind: "systemObject", object: nearestObject },
        );

        this.spaceshipControls.setClosestLandableFacility(starSystem.getLandableFacilityById(nearestObject.id) ?? null);

        const shipDiscoveryScanner = spaceship.getInternals().getDiscoveryScanner();
        const scannableObjects = starSystem.getCelestialBodies().map(toScannableObject);
        for (const entity of starSystem.getSystemEntities()) {
            const scannable = this.systemEntityProcessors.scannableObjects.dispatch(entity);
            if (scannable !== null) {
                scannableObjects.push(scannable);
            }
        }
        const scanPosition = spaceship.getTransform().getAbsolutePosition();
        const nearestScannable = scannableObjects.reduce((nearest, object) =>
            Vector3.Distance(scanPosition, object.getTransform().getAbsolutePosition()) - object.getBoundingRadius() <
            Vector3.Distance(scanPosition, nearest.getTransform().getAbsolutePosition()) - nearest.getBoundingRadius()
                ? object
                : nearest,
        );
        if (shipDiscoveryScanner !== null && isScannerInRange(shipDiscoveryScanner, scanPosition, nearestScannable)) {
            const universeId: UniverseObjectId = {
                systemCoordinates: starSystem.model.coordinates,
                idInSystem: nearestScannable.id,
            };

            const isNewDiscovery = this.player.addVisitedObjectIfNew(universeId);
            if (isNewDiscovery) {
                this.notificationManager.create(
                    "exploration",
                    "success",
                    this.t("notifications:newDiscovery", {
                        objectName: nearestScannable.name,
                    }),
                    15_000,
                );
                this.tts.enqueueSay("Charlotte", "new_discovery");
                this.onNewDiscovery.notifyObservers(universeId);
            }
        }

        const target = this.targetingSystem.getTarget();

        const distanceLY =
            target !== null
                ? metersToLightYears(
                      meters(
                          Vector3.Distance(
                              this.spaceshipControls.getTransform().getAbsolutePosition(),
                              target.getTransform().getAbsolutePosition(),
                          ),
                      ),
                  )
                : lightYears(0);

        const warpDrive = spaceship.getInternals().getWarpDrive();
        const fuelRequiredForJump = warpDrive?.getHyperJumpFuelConsumption(distanceLY) ?? 0;

        this.spaceShipLayer.displayShipHud(spaceship, fuelRequiredForJump / spaceship.getTotalFuelCapacity());

        const cameraPosition = activeControls.getActiveCamera().getWorldMatrix().getTranslation();
        const upDirection = cameraPosition
            .subtract(nearestCelestialBody.getTransform().getAbsolutePosition())
            .normalize();
        this.vehicleControls.setUpDirection(upDirection);

        this.orbitRenderer.update(this.getStarSystem().getReferencePlaneRotation());
        this.axisRenderer.update();

        // update missions
        const missionContext: MissionContext = {
            currentSystem: starSystem,
            currentItinerary: this.player.currentItinerary,
            playerPosition: activeControls.getTransform().getAbsolutePosition(),
            physicsEngine: this.physicsEngine,
        };

        const newlyCompletedMissions: Array<Mission> = [];
        this.player.currentMissions.forEach((mission) => {
            if (mission.isCompleted()) {
                return;
            }
            mission.update(missionContext);
            if (mission.isCompleted()) {
                this.player.earn(mission.getReward());
                this.tts.enqueueSay("Charlotte", "mission_complete");
                newlyCompletedMissions.push(mission);
            }
        });

        this.player.completedMissions.push(...newlyCompletedMissions);
        this.player.currentMissions = this.player.currentMissions.filter((mission) => !mission.isCompleted());
        this.targetingSystem.setKnownTargets(
            getMissionKnownTargets(
                this.player.currentMissions,
                {
                    coordinates: starSystem.model.coordinates,
                    getOrbitalObjectById: (id) => starSystem.getOrbitalObjectById(id),
                    getSystemEntities: () => starSystem.getSystemEntities(),
                },
                (entity) => this.systemEntityProcessors.targeting.dispatch(entity),
            ),
        );

        this.interactionSystem.update(deltaSeconds);
        this.interactionLayer.update(deltaSeconds);

        this.spaceShipLayer.update(
            activeControls.getTransform(),
            missionContext,
            this.keyboardLayoutMap,
            this.universeBackend,
        );

        const targetingCamera = activeControls.getActiveCamera();
        const controlledObject =
            activeControls === this.spaceshipControls
                ? spaceship
                : activeControls === this.vehicleControls
                  ? this.vehicleControls.getVehicle()
                  : null;
        targetingCamera.getViewMatrix();
        this.targetingSystem.update(targetingCamera.globalPosition);
        this.targetCursorLayer.update(targetingCamera, controlledObject, deltaSeconds);
        const targetLandingPad = spaceship.getTargetLandingPad();
        if (
            targetLandingPad !== null &&
            !spaceship.isLanded() &&
            this.targetingSystem.getTarget()?.getTransform() !== targetLandingPad.getTransform()
        ) {
            this.targetingSystem.setTarget(targetLandingPad);
        }

        const landingFacility = this.spaceshipControls.getLandingFacility();
        if (spaceship.isLandedAtFacility() && this.isUiEnabled && landingFacility !== null) {
            this.spaceStationLayer.setVisibility(true);
            this.spaceStationLayer.setStation(
                { systemCoordinates: starSystem.model.coordinates, idInSystem: landingFacility.id },
                landingFacility.name,
                this.player,
            );
        } else {
            this.spaceStationLayer.setVisibility(false);
        }

        this.targetCursorLayer.setEnabled(this.isUiEnabled && !spaceship.isLandedAtFacility());
        this.spaceShipLayer.setVisibility(
            this.isUiEnabled && activeControls === this.spaceshipControls && !spaceship.isLandedAtFacility(),
        );
    }

    /**
     * Returns the spaceship controls
     * @returns the spaceship controls
     * @throws {Error} If spaceship controls have not been initialized.
     */
    public getSpaceshipControls(): ShipControls {
        if (this.spaceshipControls === null) {
            throw new Error("Spaceship controls is null");
        }
        return this.spaceshipControls;
    }

    /**
     * Returns the character controls
     * @returns the character controls
     * @throws {Error} If character controls have not been initialized.
     */
    public getCharacterControls(): CharacterControls {
        if (this.characterControls === null) {
            throw new Error("Character controls is null");
        }
        return this.characterControls;
    }

    /**
     * Returns the default controls
     * @returns the default controls
     * @throws {Error} If default controls have not been initialized.
     */
    public getDefaultControls(): DefaultControls {
        if (this.defaultControls === null) {
            throw new Error("Default controls is null");
        }
        return this.defaultControls;
    }

    /**
     * Switches the active controller to the spaceship controls
     */
    public async switchToSpaceshipControls(): Promise<void> {
        const shipControls = this.getSpaceshipControls();
        const characterControls = this.getCharacterControls();

        this.spaceShipLayer.setVisibility(this.isUiEnabled);

        characterControls.getTransform().setEnabled(false);
        CharacterInputs.setEnabled(false);
        DefaultControlsInputs.setEnabled(false);
        VehicleInputs.setEnabled(false);

        const previousControls = this.activeControls;
        await this.setActiveControls(shipControls);

        if (previousControls !== null && this.activeControls !== null) {
            this.activeControls
                .getTransform()
                .setAbsolutePosition(previousControls.getActiveCamera().getWorldMatrix().getTranslation());

            setRotationQuaternion(
                shipControls.getTransform(),
                getRotationQuaternion(previousControls.getTransform()).clone(),
            );
        }

        shipControls.syncCameraTransform();

        SpaceShipControlsInputs.setEnabled(true);
    }

    /**
     * Switches the active controller to the character controls
     */
    public async switchToCharacterControls(): Promise<void> {
        const shipControls = this.getSpaceshipControls();
        const characterControls = this.getCharacterControls();

        this.spaceShipLayer.setVisibility(false);

        characterControls.getTransform().setEnabled(true);
        CharacterInputs.setEnabled(true);
        DefaultControlsInputs.setEnabled(false);

        const previousControls = this.activeControls;
        await this.setActiveControls(characterControls);

        if (previousControls !== null && this.activeControls !== null) {
            this.activeControls
                .getTransform()
                .setAbsolutePosition(previousControls.getActiveCamera().getWorldMatrix().getTranslation());
        }

        const spaceship = shipControls.getSpaceship();
        spaceship.spaceDots.setThrottle(0);
        SpaceShipControlsInputs.setEnabled(false);
        VehicleInputs.setEnabled(false);
        this.stopBackgroundSounds();
    }

    /**
     * Switches the active controller to the default controls
     * @param showHelpNotification Whether to display the default-controls help notification.
     */
    public async switchToDefaultControls(showHelpNotification: boolean): Promise<void> {
        const shipControls = this.getSpaceshipControls();
        const characterControls = this.getCharacterControls();
        const defaultControls = this.getDefaultControls();

        const keyboardLayoutMap = await getGlobalKeyboardLayoutMap();

        this.spaceShipLayer.setVisibility(false);

        characterControls.getTransform().setEnabled(false);
        CharacterInputs.setEnabled(false);

        const spaceship = shipControls.getSpaceship();
        spaceship.spaceDots.setThrottle(0);
        SpaceShipControlsInputs.setEnabled(false);

        VehicleInputs.setEnabled(false);

        this.stopBackgroundSounds();

        const previousControls = this.activeControls;
        await this.setActiveControls(defaultControls);

        DefaultControlsInputs.setEnabled(true);

        if (previousControls !== null && this.activeControls !== null) {
            this.activeControls
                .getTransform()
                .setAbsolutePosition(previousControls.getActiveCamera().getWorldMatrix().getTranslation());
        }

        setRotationQuaternion(
            defaultControls.getTransform(),
            getRotationQuaternion(shipControls.getTransform()).clone(),
        );

        if (showHelpNotification) {
            const moveControl = DefaultControlsInputs.map.move.bindings[0]?.control;
            const horizontalKeys =
                moveControl instanceof DPadComposite ? dPadCompositeToString(moveControl, keyboardLayoutMap) : [];
            const upDownControl = DefaultControlsInputs.map.upDown.bindings[0]?.control;
            const verticalKeys =
                upDownControl instanceof AxisComposite ? axisCompositeToString(upDownControl, keyboardLayoutMap) : [];
            const keys = horizontalKeys.concat(verticalKeys);
            this.notificationManager.create(
                "general",
                "info",
                `Move using ${keys.map((key) => key[1].replace("Key", "")).join(", ")}`,
                20_000,
            );
        }
    }

    async switchToVehicleControls(): Promise<void> {
        const characterControls = this.getCharacterControls();
        const vehicleTransform = this.vehicleControls.getTransform();

        setCollisionsEnabled(characterControls.avatar.aggregate, false);
        characterControls.getTransform().setEnabled(false);
        characterControls.avatar.aggregate.body.setLinearVelocity(Vector3.Zero());
        characterControls
            .getTransform()
            .setAbsolutePosition(vehicleTransform.getAbsolutePosition().add(vehicleTransform.forward.scale(2)));

        this.spaceShipLayer.setVisibility(false);

        SpaceShipControlsInputs.setEnabled(false);
        CharacterInputs.setEnabled(false);
        VehicleInputs.setEnabled(true);

        await this.setActiveControls(this.vehicleControls);
    }

    public getActiveControls(): Controls | null {
        return this.activeControls;
    }

    private getGroundedAvatarSpawnPosition(desiredSpawnPosition: Vector3, up: Vector3): Vector3 {
        const raycastResult = new PhysicsRaycastResult();
        this.physicsEngine.raycastToRef(
            desiredSpawnPosition.add(up.scale(200)),
            desiredSpawnPosition.add(up.scale(-200)),
            raycastResult,
            {
                collideWith: CollisionMask.ENVIRONMENT,
            },
        );

        if (!raycastResult.hasHit) {
            return desiredSpawnPosition;
        }

        return raycastResult.hitPointWorld.add(raycastResult.hitNormalWorld.scale(1.0));
    }

    private async setActiveControls(controls: Controls): Promise<void> {
        this.activeControls = controls;
        this.scene.activeCameras?.forEach((camera) => {
            camera.detachControl();
        });

        this.scene.activeCamera?.detachControl();

        const camera = controls.getActiveCamera();

        this.setActiveCamera(camera);

        if (controls.shouldLockPointer()) {
            await this.scene.getEngine().getRenderingCanvas()?.requestPointerLock();
        } else {
            document.exitPointerLock();
        }
    }

    private setActiveCamera(camera: Camera): void {
        this.scene.activeCamera = camera;
        this.scene.activeCameras = [camera];
        camera.attachControl(true);
    }

    /**
     * Stops the background sounds of the spaceship
     */
    public stopBackgroundSounds(): void {
        const spaceship = this.getSpaceshipControls().getSpaceship();
        spaceship.soundInstances.acceleratingWarpDrive.setVolume(0);
        spaceship.soundInstances.deceleratingWarpDrive.setVolume(0);
        spaceship.soundInstances.thruster.setVolume(0);
    }

    /**
     * Returns the star system
     * @returns the star system
     * @throws {Error} If the star system has not been initialized.
     */
    public getStarSystem(): StarSystemController {
        if (this.starSystem === null) {
            throw new Error("Star system not initialized");
        }
        return this.starSystem;
    }

    public hideHtmlUI(): void {
        this.spaceShipLayer.setVisibility(false);
        this.targetCursorLayer.setEnabled(false);
        this.spaceStationLayer.setVisibility(false);
    }

    public setUIEnabled(enabled: boolean): void {
        this.isUiEnabled = enabled;
        this.notificationManager.setVisible(enabled);
    }

    public setTarget(target: Target | Transformable | null): void {
        if (target !== null && this.targetingSystem.getTarget()?.getTransform() === target.getTransform()) {
            this.targetingSystem.setTarget(null);
            this.soundPlayer.playNow("target_unlock");
            return;
        }

        if (target === null) {
            return;
        }

        this.targetingSystem.setTarget(target);
        this.soundPlayer.playNow("target_lock");
    }

    /**
     * Creates a visible target inside the current star system to aim for another star system.
     * This target will display the name of the target system and its distance.
     * @param targetSeed the seed of the target system
     */
    public setSystemAsTarget(targetSeed: StarSystemCoordinates): void {
        let target = this.getStarSystem()
            .getSystemTargets()
            .find((systemTarget) => starSystemCoordinatesEquals(systemTarget.systemCoordinates, targetSeed));

        if (target === undefined) {
            const newTarget = this.getStarSystem().addSystemTarget(targetSeed, this.universeBackend);
            if (newTarget !== null) {
                target = newTarget;
                this.targetingSystem.addContacts([createDefaultTargetContact(createSystemTarget(target))]);
            }
        }

        if (target !== undefined) {
            this.targetingSystem.setTarget(target, { forcedValue: true });
        }
    }

    public render(): void {
        this.scene.render();
    }

    public attachControl(): void {
        this.scene.attachControl();
    }

    public detachControl(): void {
        this.scene.detachControl();
        this.hideHtmlUI();
    }

    public getMainScene(): Scene {
        return this.scene;
    }
}
