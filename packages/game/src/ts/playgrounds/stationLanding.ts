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

import { DirectionalLight, GlowLayer } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import type { StarSystemModel } from "@cosmos-journeyer/universe-model";

import { getSunModel } from "@/backend/universe/customSystems/sol/sun";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { ModuleAssets } from "@/frontend/assets/moduleAssets";
import { loadRenderingAssets } from "@/frontend/assets/renderingAssets";
import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { TtsMock } from "@/frontend/audio/tts";
import { ClusteredLightingSystem } from "@/frontend/helpers/clusteredLightingSystem";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";
import { ShipControls } from "@/frontend/spaceship/shipControls";
import { SpaceShipControlsInputs } from "@/frontend/spaceship/spaceShipControlsInputs";
import { NotificationManagerMock } from "@/frontend/ui/notificationManager";

import { I18n } from "@/i18n";
import { generateSpaceStationModel } from "@/modules/orbitalFacilities/proceduralGeneration/spaceStationModelGenerator";
import { SpaceStation } from "@/modules/orbitalFacilities/spaceStation";
import { Settings } from "@/settings";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for testing station landing approaches.
 */
export async function createStationLandingScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, {
        useFloatingOrigin: true,
    });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);
    const t = (await I18n.New()).getT();

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const assets = await loadRenderingAssets(scene, progressMonitor);

    const tts = new TtsMock();
    const soundPlayer = new SoundPlayerMock();
    const notificationManager = new NotificationManagerMock();
    const shipControls = await ShipControls.CreateDefault(scene, assets, tts, soundPlayer, notificationManager, t);

    SpaceShipControlsInputs.setEnabled(true);

    const camera = shipControls.thirdPersonCamera;
    camera.maxZ = Settings.EARTH_RADIUS * 1e5;
    scene.activeCamera = camera;
    camera.attachControl();

    const coordinates = {
        starSectorX: 0,
        starSectorY: 0,
        starSectorZ: 0,
        localX: 0,
        localY: 0,
        localZ: 0,
    };

    const systemModel: StarSystemModel = {
        name: "Station Landing PG",
        coordinates: coordinates,
        stellarObjects: [getSunModel()],
        planets: [],
        satellites: [],
        anomalies: [],
    };

    const urlParams = new URLSearchParams(window.location.search);
    const seedParam = urlParams.get("seed");

    const spaceStationModel = generateSpaceStationModel(
        "station",
        seedParam !== null ? Number(seedParam) : Math.random() * Settings.SEED_HALF_RANGE,
        systemModel.stellarObjects[0],
        systemModel,
    );

    const spaceStation = new SpaceStation(spaceStationModel, { assets, scene, moduleAssets: new ModuleAssets([]) });
    const clusteredLightingSystem = new ClusteredLightingSystem(scene);
    clusteredLightingSystem.registerRegion(spaceStation);
    clusteredLightingSystem.registerRegion(shipControls.getSpaceship());

    const landingBay = spaceStation.landingBays[0];
    if (landingBay === undefined) {
        throw new Error("Space station has no landing bay");
    }

    const facility = {
        id: spaceStationModel.id,
        name: spaceStationModel.name,
        getTransform: () => spaceStation.getTransform(),
        getBoundingRadius: () => spaceStation.getBoundingRadius(),
        getLandingPadProvider: () => spaceStation.getLandingPadProvider(),
    };

    const spawnOnPadParam = urlParams.get("spawnOnPad");
    if (spawnOnPadParam !== null) {
        const landingPad = landingBay.landingPads[0];
        if (landingPad === undefined) {
            throw new Error("Landing bay has no landing pad");
        }
        shipControls.getSpaceship().spawnOnPad(landingPad);
    } else {
        landingBay.getTransform().position.addToRef(new Vector3(0, 3e3, 0), shipControls.getTransform().position);
        lookAt(shipControls.getTransform(), spaceStation.getTransform().position, scene.useRightHandedSystem);
    }

    shipControls.getTransform().computeWorldMatrix(true);
    shipControls.syncCameraTransform();
    shipControls.setClosestLandableFacility(facility);

    new DirectionalLight("sun", new Vector3(-1, -1, 1).normalize(), scene);
    new GlowLayer("glow", scene);

    clusteredLightingSystem.update(camera);
    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);
        shipControls.update(deltaSeconds);
        spaceStation.update(camera.globalPosition, deltaSeconds);
        shipControls.syncThirdPersonCameraPosition();
        clusteredLightingSystem.update(camera);
    });

    attachImageProcessingPipeline(scene, shipControls.getCameras());

    return scene;
}
