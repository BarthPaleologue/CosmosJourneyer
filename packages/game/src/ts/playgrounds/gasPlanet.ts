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

import { DirectionalLight, Scene, Vector3 } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core";
import { SolarTemperature } from "@cosmos-journeyer/physics";
import { generateGasPlanetModel } from "@cosmos-journeyer/universe-generation";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadTextures } from "@/frontend/assets/textures";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { CelestialBodyUberShaderPass } from "@/frontend/postProcesses/celestialBodyUberShader/celestialBodyUberShaderPass";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";
import { RingsProceduralPatternLut } from "@/frontend/postProcesses/rings/ringsProceduralLut";
import { GasPlanet } from "@/frontend/universe/planets/gasPlanet/gasPlanet";

import { addToWindow } from "@/utils/addToWindow";
import { getRgbFromTemperature } from "@/utils/specrend";

import { ItemPool } from "../utils/itemPool";
import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting gas-planet rendering.
 */
export async function createGasPlanetScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.setAll(0);

    const textures = await loadTextures(scene, engine, progressMonitor);

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const urlParams = new URLSearchParams(window.location.search);
    const seed = urlParams.get("seed");

    const gasPlanetModel = generateGasPlanetModel(
        "gasPlanet",
        seed !== null ? Number(seed) : Math.floor(Math.random() * 10_000),
        "Gas Planet",
        [],
    );

    const ringsLutPool = new ItemPool<RingsProceduralPatternLut>(() => new RingsProceduralPatternLut(scene));

    const planet = new GasPlanet(gasPlanetModel, textures, ringsLutPool, scene);

    const controls = new DefaultControls(scene);

    const camera = controls.getActiveCamera();
    controls.speed = gasPlanetModel.radius;
    camera.maxZ = 1e10;

    controls.getTransform().setAbsolutePosition(new Vector3(0, 1, -2).scaleInPlace(gasPlanetModel.radius * 2));
    lookAt(controls.getTransform(), Vector3.Zero(), scene.useRightHandedSystem);

    // This attaches the camera to the canvas
    camera.attachControl();

    const depthRendererManager = new DepthRendererManager(scene);

    const light = new DirectionalLight("light1", new Vector3(-7, -5, 10).normalize(), scene);
    const lightColor = getRgbFromTemperature(SolarTemperature);
    light.diffuse.set(lightColor.r, lightColor.g, lightColor.b);

    const celestialBodyUberShader = new CelestialBodyUberShaderPass(
        {
            transform: planet.getTransform(),
            boundingRadius: planet.getBoundingRadius(),
            emitsLight: false,
        },
        {
            atmosphere: planet.atmosphereUniforms,
            rings: planet.ringsUniforms,
        },
        { stellarObjects: [light], shadowCasters: [planet] },
        depthRendererManager,
        scene,
    );
    camera.attachPostProcess(celestialBodyUberShader.get());

    if (planet.ringsUniforms) {
        await new Promise<void>((resolve) => {
            if (planet.ringsUniforms?.patternLut.type === "procedural") {
                planet.ringsUniforms.patternLut.lut.getTexture().executeWhenReady(() => {
                    resolve();
                });
            }
        });
    }

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(scene.getEngine());
        controls.update(deltaSeconds);
        planet.updateMaterial([light], deltaSeconds);
    });

    attachImageProcessingPipeline(scene, [camera], { depthRendererManager });

    addToWindow("planet", planet);

    return scene;
}
