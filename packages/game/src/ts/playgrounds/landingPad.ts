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

import { ClusteredLightContainer, Color3, HemisphericLight, Scene, Vector3 } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { ProceduralSpotLightInstances } from "@/frontend/assets/procedural/spotLight";
import type { ProceduralSpotLightInstanceData } from "@/frontend/assets/procedural/spotLight";
import { loadConcreteTextures } from "@/frontend/assets/textures/materials/concrete";
import { createSquareTextDecalTexture } from "@/frontend/assets/textures/squareTextDecalTexture";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";
import { LandingPadSize } from "@/frontend/universe/orbitalFacility/landingPadProvider";

import { LandingPad } from "@/modules/orbitalFacilities/assets/landingPad/landingPad";
import { createLandingPadMaterial } from "@/modules/orbitalFacilities/assets/landingPad/landingPadMaterial";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting landing-pad geometry.
 */
export async function createLandingPadScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.clearColor.set(0.1, 0.1, 0.1, 1);
    scene.useRightHandedSystem = true;

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const controls = new DefaultControls(scene);
    controls.speed = 10;

    const camera = controls.getActiveCamera();
    camera.attachControl();

    controls.getTransform().position.copyFromFloats(0, 30, -100);
    lookAt(controls.getTransform(), Vector3.Zero(), scene.useRightHandedSystem);

    const textures = await loadConcreteTextures(engine, progressMonitor);
    const landingPadMaterial = createLandingPadMaterial(textures, scene);

    const decalTexture = createSquareTextDecalTexture("LandingPadCenterDecal", "A1", scene);

    const landingPad = new LandingPad("0", LandingPadSize.MEDIUM, landingPadMaterial, scene, {
        centerDecalTexture: decalTexture,
    });

    const spotLights = new ProceduralSpotLightInstances(Math.PI / 2, scene);

    const padSize = landingPad.getPadSize();
    const instanceData: Array<ProceduralSpotLightInstanceData> = [];
    for (const corner of landingPad.getCorners()) {
        instanceData.push({
            rootPosition: corner,
            lookAtTarget: landingPad.getTransform().position,
            color: Color3.White(),
            upDirection: landingPad.getTransform().up,
            range: 50 * padSize,
            intensity: 3_500,
            postHeight: 10 * padSize,
            lampSize: 2,
        });
    }
    spotLights.setInstances(instanceData);

    new ClusteredLightContainer("lightContainer", spotLights.lights, scene);

    const ambient = new HemisphericLight("ambientLight", Vector3.Up(), scene);
    ambient.intensity = 0.3;

    attachImageProcessingPipeline(scene, [camera]);

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);
        controls.update(deltaSeconds);
    });

    return scene;
}
