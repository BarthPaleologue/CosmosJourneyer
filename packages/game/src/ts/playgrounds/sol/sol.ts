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

import { Scene, Vector3 } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core";
import { seconds } from "@cosmos-journeyer/physics";

import { getSolSystemModel } from "@/backend/universe/customSystems/sol/sol";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { ModuleAssets } from "@/frontend/assets/moduleAssets";
import { loadRenderingAssets } from "@/frontend/assets/renderingAssets";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { PostProcessManager } from "@/frontend/postProcesses/postProcessManager";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";
import { getSystemTargets } from "@/frontend/targeting/createTargets";
import { createDefaultSensors } from "@/frontend/targeting/sensors";
import { createDefaultTargetContact } from "@/frontend/targeting/targetContact";
import { TargetingSystem } from "@/frontend/targeting/targetingSystem";
import { TargetCursorLayer } from "@/frontend/ui/targeting/targetCursorLayer";
import { TerrainSystemCpu } from "@/frontend/universe/planets/telluricPlanet/terrain/system/terrainSystemCpu";
import { StarSystemController } from "@/frontend/universe/starSystemController";
import { StarSystemLoader } from "@/frontend/universe/starSystemLoader";

import { I18n } from "@/i18n";
import { Settings } from "@/settings";

import { enablePhysics } from "../utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for exploring the authored Solar System.
 */
export async function createSolScene(engine: AbstractEngine, progressMonitor: ILoadingProgressMonitor): Promise<Scene> {
    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const t = (await I18n.New()).getT();

    const assets = await loadRenderingAssets(scene, progressMonitor);
    const moduleAssets = new ModuleAssets([]);

    const scalingFactor = 6_000e3 * 11;

    const controls = new DefaultControls(scene);

    const camera = controls.getActiveCamera();
    controls.speed = scalingFactor;
    camera.maxZ *= scalingFactor;
    camera.attachControl();

    const depthRendererManager = new DepthRendererManager(scene);

    const terrainSystemResult = await TerrainSystemCpu.New(Settings.VERTEX_RESOLUTION);
    if (!terrainSystemResult.success) {
        throw terrainSystemResult.error;
    }
    const terrainSystem = terrainSystemResult.value;

    const starSystemLoader = new StarSystemLoader();
    const systemEntityLoader = new SystemEntityLoader();
    const systemEntityProcessors = new SystemEntityProcessors();
    const starSystemControllerResult = await StarSystemController.CreateAsync(
        getSolSystemModel(),
        starSystemLoader,
        [],
        systemEntityLoader,
        terrainSystem,
        assets,
        moduleAssets,
        depthRendererManager,
        scene,
        progressMonitor,
        systemEntityProcessors,
    );
    if (!starSystemControllerResult.success) {
        throw starSystemControllerResult.error;
    }
    const starSystemController = starSystemControllerResult.value;
    starSystemController.initPositions(2, seconds(Date.now() / 1000));

    const sun = starSystemController.getStellarObjects()[0];

    controls
        .getTransform()
        .position.copyFrom(
            sun.getTransform().position.add(new Vector3(0, 1, -2).scaleInPlace(sun.getBoundingRadius() * 7)),
        );
    lookAt(controls.getTransform(), sun.getTransform().position, scene.useRightHandedSystem);

    const postProcessManager = new PostProcessManager(depthRendererManager, scene);
    postProcessManager.addCelestialBodies(
        starSystemController.getCelestialBodies(),
        starSystemController.stellarLightSystem,
        [starSystemController.starFieldBox.mesh],
    );

    const targetingSystem = new TargetingSystem(createDefaultSensors());
    const targetCursorLayer = new TargetCursorLayer(targetingSystem, t);
    const targets = getSystemTargets(starSystemController, (entity) =>
        systemEntityProcessors.targeting.dispatch(entity),
    );
    targetingSystem.addContacts(targets.map(createDefaultTargetContact));

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(scene.getEngine());
        controls.update(deltaSeconds);

        terrainSystem.update();
        postProcessManager.update(deltaSeconds);
        starSystemController.update(deltaSeconds, terrainSystem);
        camera.getViewMatrix();
        targetingSystem.update(camera.globalPosition);
        targetCursorLayer.update(camera, null, deltaSeconds);
    });

    scene.onBeforeCameraRenderObservable.add((cam) => {
        depthRendererManager.setActiveCamera(cam);
    });

    return scene;
}
