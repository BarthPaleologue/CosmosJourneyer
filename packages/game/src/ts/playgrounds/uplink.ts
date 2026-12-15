//  This file is part of Cosmos Journeyer
//
//  Copyright (C) 2026 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>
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

import { DirectionalLight, Scene, Vector3 } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadConcreteTextures } from "@/frontend/assets/textures/materials/concrete";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { getBoundingRadius } from "@/frontend/helpers/boundingRadius";
import { ClusteredLightingSystem } from "@/frontend/helpers/clusteredLightingSystem";
import { initializeCsg2 } from "@/frontend/helpers/csg2";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";
import { createLandingPadMaterial } from "@/frontend/universe/orbitalFacility/landingPadMaterial";

import { Uplink } from "@/modules/uplink/uplink";
import type { UplinkModel } from "@/modules/uplink/uplinkModel";

import { addToWindow, enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting the uplink structure.
 */
export async function createUplinkScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0.03, 0.03, 0.05, 1);

    new DirectionalLight("ambientLight", Vector3.Down(), scene);
    await enablePhysics(scene, { gravity: Vector3.Zero() });
    await initializeCsg2();

    const concreteTextures = await loadConcreteTextures(engine, progressMonitor);
    const landingPadMaterial = createLandingPadMaterial(concreteTextures, scene);

    const model = { type: "uplink" } as const satisfies UplinkModel;
    const uplink = new Uplink(model, landingPadMaterial, scene);
    const boundingRadius = getBoundingRadius(uplink.getTransform());

    const clusteredLightingSystem = new ClusteredLightingSystem(scene);
    clusteredLightingSystem.registerRegion(uplink);

    const controls = new DefaultControls(scene);
    controls.speed = boundingRadius;
    controls.getTransform().position.copyFromFloats(0, 0.12 * boundingRadius, 1.2 * boundingRadius);
    lookAt(controls.getTransform(), Vector3.Zero(), scene.useRightHandedSystem);

    const camera = controls.getActiveCamera();
    camera.maxZ = 10 * boundingRadius;
    camera.attachControl();

    attachImageProcessingPipeline(scene, [camera]);

    clusteredLightingSystem.update(camera);
    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);

        controls.update(deltaSeconds);
        uplink.update(camera.globalPosition, deltaSeconds);
        clusteredLightingSystem.update(camera);
    });

    addToWindow("uplink", uplink);

    return scene;
}
