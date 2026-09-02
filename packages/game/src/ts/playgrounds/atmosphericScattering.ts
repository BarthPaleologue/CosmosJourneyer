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

import { DirectionalLight, MeshBuilder, Vector3 } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Scene } from "@babylonjs/core/scene";
import { EarthMass, pascals } from "@cosmos-journeyer/physics";
import type { AtmosphereModel } from "@cosmos-journeyer/universe-model";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { AtmosphereUniforms } from "@/frontend/postProcesses/atmosphere/atmosphereUniforms";
import { CelestialBodyUberShaderPass } from "@/frontend/postProcesses/celestialBodyUberShader/celestialBodyUberShaderPass";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting atmospheric scattering.
 */
export async function createAtmosphericScatteringScene(
    engine: AbstractEngine,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    const scalingFactor = 6_000e3;

    const controls = new DefaultControls(scene);

    const camera = controls.getActiveCamera();
    controls.speed = scalingFactor;
    camera.maxZ *= scalingFactor;

    controls.getTransform().setAbsolutePosition(new Vector3(0, 1, -2).scaleInPlace(scalingFactor));
    lookAt(controls.getTransform(), Vector3.Zero(), scene.useRightHandedSystem);

    // This attaches the camera to the canvas
    camera.attachControl();

    const depthRendererManager = new DepthRendererManager(scene);

    const light = new DirectionalLight("light1", new Vector3(-1, 0, 0), scene);

    const sphere = MeshBuilder.CreateSphere("sphere", { diameter: 2 * scalingFactor, segments: 64 }, scene);

    const atmosphereModel: AtmosphereModel = {
        seaLevelPressure: pascals(101_325),
        greenHouseEffectFactor: 0.5,
        gasMix: [
            ["N2", 0.78],
            ["O2", 0.21],
            ["Ar", 0.01],
        ],
        aerosols: {
            tau550: 0.05,
            settlingCoefficient: 0.15,
            particleRadius: 0.5e-6,
            angstromExponent: 0,
        },
    };
    const atmosphereUniforms = new AtmosphereUniforms(scalingFactor, EarthMass, 298, atmosphereModel);

    const atmosphere = new CelestialBodyUberShaderPass(
        {
            transform: sphere,
            boundingRadius: scalingFactor,
            emitsLight: false,
        },
        {
            atmosphere: atmosphereUniforms,
            rings: null,
        },
        { stellarObjects: [light], shadowCasters: [] },
        depthRendererManager,
        scene,
    );
    camera.attachPostProcess(atmosphere.get());

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(scene.getEngine());
        controls.update(deltaSeconds);
    });

    scene.onBeforeCameraRenderObservable.add((cam) => {
        depthRendererManager.setActiveCamera(cam);
    });

    attachImageProcessingPipeline(scene, [camera], { depthRendererManager });

    return Promise.resolve(scene);
}
