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
import {
    generateJuliaSetModel,
    generateMandelboxModel,
    generateMandelbulbModel,
    generateMengerSpongeModel,
    generateSierpinskiPyramidModel,
} from "@cosmos-journeyer/universe-generation";

import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";

import { JuliaSet } from "@/modules/fractalAnomalies/juliaSet/juliaSet";
import { Mandelbox } from "@/modules/fractalAnomalies/mandelbox/mandelbox";
import { Mandelbulb } from "@/modules/fractalAnomalies/mandelbulb/mandelbulb";
import { MengerSponge } from "@/modules/fractalAnomalies/mengerSponge/mengerSponge";
import { SierpinskiPyramid } from "@/modules/fractalAnomalies/sierpinskiPyramid/sierpinskiPyramid";

import { enableShadows } from "./utils";

type RaymarchedFractal = JuliaSet | Mandelbox | Mandelbulb | MengerSponge;

type FractalPreview = {
    cameraRadius: number;
    wheelPrecisionDivisor: number;
} & (
    | {
          kind: "raymarched";
          create: (seed: number, scene: Scene, depthRendererManager: DepthRendererManager) => RaymarchedFractal;
      }
    | {
          kind: "mesh";
          create: (seed: number, scene: Scene) => SierpinskiPyramid;
      }
);

const fractalPreviews = new Map<string, FractalPreview>([
    [
        "juliaSet",
        {
            kind: "raymarched",
            cameraRadius: 3000e3,
            wheelPrecisionDivisor: 30e3,
            create: (seed, scene, depth) =>
                new JuliaSet(generateJuliaSetModel("juliaSet", seed, "Julia Set", []), scene, depth),
        },
    ],
    [
        "mandelbox",
        {
            kind: "raymarched",
            cameraRadius: 500e3,
            wheelPrecisionDivisor: 1e3,
            create: (seed, scene, depth) =>
                new Mandelbox(generateMandelboxModel("mandelbox", seed, "Mandelbox", []), scene, depth),
        },
    ],
    [
        "mandelbulb",
        {
            kind: "raymarched",
            cameraRadius: 3000e3,
            wheelPrecisionDivisor: 30e3,
            create: (seed, scene, depth) =>
                new Mandelbulb(generateMandelbulbModel("mandelbulb", seed, "Mandelbulb", []), scene, depth),
        },
    ],
    [
        "mengerSponge",
        {
            kind: "raymarched",
            cameraRadius: 500e3,
            wheelPrecisionDivisor: 1e3,
            create: (seed, scene, depth) =>
                new MengerSponge(generateMengerSpongeModel("mengerSponge", seed, "Menger Sponge", []), scene, depth),
        },
    ],
    [
        "sierpinski",
        {
            kind: "mesh",
            cameraRadius: 500e3,
            wheelPrecisionDivisor: 1e3,
            create: (seed, scene) =>
                new SierpinskiPyramid(
                    generateSierpinskiPyramidModel("sierpinski", seed, "Sierpinski Pyramid", []),
                    scene,
                ),
        },
    ],
]);

/**
 * Renders the anomaly selected by the `fractal` URL parameter.
 * @param engine Rendering engine.
 * @returns A preview scene with an orbit camera around the anomaly.
 */
export async function createFractalScene(engine: AbstractEngine): Promise<Scene> {
    const urlParams = new URLSearchParams(window.location.search);
    const fractal = urlParams.get("fractal") ?? "mandelbulb";
    const preview = fractalPreviews.get(fractal);
    if (preview === undefined) {
        throw new Error(`Unknown fractal: ${fractal}. Available fractals: ${[...fractalPreviews.keys()].join(", ")}`);
    }

    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0.05, 0.05, 0.08, 1);

    const camera = new ArcRotateCamera("ArcRotateCamera", 0, 3.14 / 3, preview.cameraRadius, Vector3.Zero(), scene);
    camera.attachControl();
    camera.wheelPrecision /= preview.wheelPrecisionDivisor;
    camera.maxZ = 10e7;

    const light = new DirectionalLight("anomalyLight", new Vector3(-1, -1, -1).normalize(), scene);
    const seed = Number(urlParams.get("seed") ?? Math.random() * 100_000);

    let anomaly: RaymarchedFractal | SierpinskiPyramid;
    if (preview.kind === "raymarched") {
        const depthRendererManager = new DepthRendererManager(scene);
        const raymarched = preview.create(seed, scene, depthRendererManager);
        scene.onBeforeRenderObservable.add(() => {
            raymarched.update(getDeltaSeconds(engine));
        });
        scene.onBeforeCameraRenderObservable.add((cam) => {
            depthRendererManager.setActiveCamera(cam);
        });
        anomaly = raymarched;
    } else {
        anomaly = preview.create(seed, scene);
        enableShadows(light, { maxZ: camera.radius + anomaly.getBoundingRadius() });
    }

    scene.onDisposeObservable.add(() => {
        anomaly.dispose();
    });

    attachImageProcessingPipeline(scene, [camera]);
    return Promise.resolve(scene);
}
