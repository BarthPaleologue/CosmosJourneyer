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
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { ClusteredLightingSystem } from "@/frontend/helpers/clusteredLightingSystem";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";

import { generateSpaceStationModel } from "@/modules/orbitalFacilities/proceduralGeneration/spaceStationModelGenerator";
import { SpaceStation } from "@/modules/orbitalFacilities/spaceStation";
import { Settings } from "@/settings";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting procedural station geometry.
 */
export async function createSpaceStationScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, {
        useFloatingOrigin: true,
    });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const assets = await loadRenderingAssets(scene, progressMonitor);

    const defaultControls = new DefaultControls(scene);
    defaultControls.speed = 2000;

    const camera = defaultControls.getActiveCamera();
    camera.maxZ = Settings.EARTH_RADIUS * 1e5;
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
        name: "Space Station PG",
        coordinates: coordinates,
        stellarObjects: [getSunModel()],
        planets: [],
        satellites: [],
        anomalies: [],
    };

    const sunModel = systemModel.stellarObjects[0];

    const urlParams = new URLSearchParams(window.location.search);
    const seedParam = urlParams.get("seed");

    const spaceStationModel = generateSpaceStationModel(
        "station",
        seedParam !== null ? Number(seedParam) : Math.random() * Settings.SEED_HALF_RANGE,
        sunModel,
        systemModel,
    );

    const spaceStation = new SpaceStation(spaceStationModel, { assets, scene, moduleAssets: new ModuleAssets([]) });
    const clusteredLightingSystem = new ClusteredLightingSystem(scene);
    clusteredLightingSystem.registerRegion(spaceStation);

    const landingBay = spaceStation.landingBays[0];
    if (landingBay === undefined) {
        throw new Error("Space station has no landing bay");
    }

    landingBay.getTransform().position.addToRef(new Vector3(0, 3e3, 0), defaultControls.getTransform().position);

    lookAt(defaultControls.getTransform(), spaceStation.getTransform().position, scene.useRightHandedSystem);

    new DirectionalLight("sun", new Vector3(-1, -1, 1).normalize(), scene);

    new GlowLayer("glow", scene);

    clusteredLightingSystem.update(camera);
    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);

        defaultControls.update(deltaSeconds);

        const cameraWorldPosition = camera.globalPosition;

        spaceStation.update(cameraWorldPosition, deltaSeconds);
        clusteredLightingSystem.update(camera);
    });

    attachImageProcessingPipeline(scene, [camera]);

    return scene;
}
