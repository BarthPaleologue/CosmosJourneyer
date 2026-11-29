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

import { ArcRotateCamera, DirectionalLight, Scene, Vector3 } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core";
import { generateSierpinskiPyramidModel } from "@cosmos-journeyer/universe-generation";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { CelestialBodyUberShaderPass } from "@/frontend/postProcesses/celestialBodyUberShader/celestialBodyUberShaderPass";
import { EmptyCelestialBody } from "@/frontend/universe/emptyCelestialBody";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting Sierpinski-pyramid rendering.
 */
export async function createSierpinskiScene(
    engine: AbstractEngine,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;

    const urlParams = new URLSearchParams(window.location.search);

    const camera = new ArcRotateCamera("ArcRotateCamera", 0, 3.14 / 3, 500e3, Vector3.Zero(), scene);
    camera.attachControl();
    camera.wheelPrecision /= 1e3;
    camera.maxZ = 10e7;

    const light = new DirectionalLight("anomalyLight", new Vector3(-1, -1, -1).normalize(), scene);

    const depthRendererManager = new DepthRendererManager(scene);

    const sierpinskiPyramidModel = generateSierpinskiPyramidModel(
        "sierpinski",
        Number(urlParams.get("seed") ?? Math.random() * 100_000),
        "Sierpinski Pyramid",
        [],
    );

    const sierpinskiPyramid = new EmptyCelestialBody(sierpinskiPyramidModel, scene);

    const pp = new CelestialBodyUberShaderPass(
        {
            transform: sierpinskiPyramid.getTransform(),
            boundingRadius: sierpinskiPyramid.getBoundingRadius(),
            emitsLight: false,
        },
        { raymarchedBody: sierpinskiPyramidModel },
        { stellarObjects: [light], shadowCasters: [] },
        depthRendererManager,
        scene,
    );

    scene.cameras.forEach((cam) => cam.attachPostProcess(pp.get()));
    scene.onNewCameraAddedObservable.add((cam) => {
        cam.attachPostProcess(pp.get());
    });

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);
        pp.update(deltaSeconds);
    });

    scene.onBeforeCameraRenderObservable.add((cam) => {
        depthRendererManager.setActiveCamera(cam);
    });

    return Promise.resolve(scene);
}
