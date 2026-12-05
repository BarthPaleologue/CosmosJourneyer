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

import { ArcRotateCamera, DirectionalLight } from "@babylonjs/core";
import type { TransformNode } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";
import type { ProceduralRingsModel } from "@cosmos-journeyer/universe-model";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { CelestialBodyUberShaderPass } from "@/frontend/postProcesses/celestialBodyUberShader/celestialBodyUberShaderPass";
import { RingsProceduralPatternLut } from "@/frontend/postProcesses/rings/ringsProceduralLut";
import { RingsUniforms } from "@/frontend/postProcesses/rings/ringsUniform";

import { ItemPool } from "@/utils/itemPool";

import { JuliaSet } from "@/modules/fractalAnomalies/juliaSet/juliaSet";
import { generateJuliaSetModel } from "@/modules/fractalAnomalies/juliaSet/juliaSetModel";
import { Mandelbox } from "@/modules/fractalAnomalies/mandelbox/mandelbox";
import { generateMandelboxModel } from "@/modules/fractalAnomalies/mandelbox/mandelboxModel";
import { Mandelbulb } from "@/modules/fractalAnomalies/mandelbulb/mandelbulb";
import { generateMandelbulbModel } from "@/modules/fractalAnomalies/mandelbulb/mandelbulbModel";
import { MengerSponge } from "@/modules/fractalAnomalies/mengerSponge/mengerSponge";
import { generateMengerSpongeModel } from "@/modules/fractalAnomalies/mengerSponge/mengerSpongeModel";
import { SierpinskiPyramid } from "@/modules/fractalAnomalies/sierpinskiPyramid/sierpinskiPyramid";
import { generateSierpinskiPyramidModel } from "@/modules/fractalAnomalies/sierpinskiPyramid/sierpinskiPyramidModel";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting procedural anomalies in XR.
 */
export async function createXrScene(
    engine: AbstractEngine,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;

    const urlParams = new URLSearchParams(window.location.search);

    const camera = new ArcRotateCamera("ArcRotateCamera", 0, 3.14 / 3, 5, Vector3.Zero(), scene);
    camera.attachControl();
    camera.lowerRadiusLimit = 0.5;
    camera.wheelPrecision *= 100;
    camera.minZ = 0.01;

    const depthRendererManager = new DepthRendererManager(scene);
    const light = new DirectionalLight("xrAnomalyLight", new Vector3(-1, -0.4, -0.7).normalize(), scene);
    const ringsLutPool = new ItemPool<RingsProceduralPatternLut>(() => new RingsProceduralPatternLut(scene));
    const ringsReadyPromises: Array<Promise<void>> = [];

    /**
     * @param transform - Anomaly transform, including its visual scale.
     * @param boundingRadius - Unscaled anomaly radius.
     * @returns Ring uniforms scaled to the visible anomaly.
     */
    function createAnomalyRings(transform: TransformNode, boundingRadius: number): RingsUniforms {
        const visualRadius = boundingRadius * transform.scalingDeterminant;
        const frequencyScale = 1e6 / visualRadius;
        const ringsModel: ProceduralRingsModel = {
            type: "procedural",
            innerRadius: meters(visualRadius * 1.15),
            outerRadius: meters(visualRadius * 1.85),
            seed: Math.random() * 1000,
            frequency: 12.0 * frequencyScale,
            iceAlbedo: { r: 0.8, g: 0.88, b: 1.0 },
            dustAlbedo: { r: 0.7, g: 0.55, b: 0.45 },
        };

        const ringsUniforms = RingsUniforms.NewProcedural(ringsModel, ringsLutPool, visualRadius * 0.1, scene);
        ringsReadyPromises.push(
            new Promise<void>((resolve) => {
                if (ringsUniforms.patternLut.type !== "procedural") {
                    resolve();
                    return;
                }

                ringsUniforms.patternLut.lut.getTexture().executeWhenReady(() => {
                    resolve();
                });
            }),
        );

        return ringsUniforms;
    }

    /** @returns Transform of the XR-scale Mandelbulb. */
    function createMandelbulb(): TransformNode {
        const mandelBulbModel = generateMandelbulbModel(Math.random() * 100_000);
        const mandelbulb = new Mandelbulb(mandelBulbModel, scene, depthRendererManager);
        setupAnomaly(mandelbulb);
        mandelbulb.getTransform().scalingDeterminant = 1 / 400e3;
        const ringsUniforms = createAnomalyRings(mandelbulb.getTransform(), mandelbulb.getBoundingRadius());

        const mandelbulbPP = new CelestialBodyUberShaderPass(
            {
                transform: mandelbulb.getTransform(),
                boundingRadius: mandelbulb.getBoundingRadius() * mandelbulb.getTransform().scalingDeterminant,
                emitsLight: false,
            },
            { rings: ringsUniforms },
            { stellarObjects: [light], shadowCasters: [] },
            depthRendererManager,
            scene,
        );

        setupPP(mandelbulbPP);

        return mandelbulb.getTransform();
    }

    /** @returns Transform of the XR-scale Julia set. */
    function createJulia(): TransformNode {
        const juliaModel = generateJuliaSetModel(Math.random() * 100_000);
        const julia = new JuliaSet(juliaModel, scene, depthRendererManager);
        setupAnomaly(julia);
        julia.getTransform().scalingDeterminant = 1 / 400e3;
        const ringsUniforms = createAnomalyRings(julia.getTransform(), julia.getBoundingRadius());

        const juliaPP = new CelestialBodyUberShaderPass(
            {
                transform: julia.getTransform(),
                boundingRadius: julia.getBoundingRadius() * julia.getTransform().scalingDeterminant,
                emitsLight: false,
            },
            { rings: ringsUniforms },
            { stellarObjects: [light], shadowCasters: [] },
            depthRendererManager,
            scene,
        );

        setupPP(juliaPP);

        return julia.getTransform();
    }

    /** @returns Transform of the XR-scale Mandelbox. */
    function createMandelbox(): TransformNode {
        const mandelboxModel = generateMandelboxModel(Math.random() * 100_000);
        const mandelbox = new Mandelbox(mandelboxModel, scene, depthRendererManager);
        setupAnomaly(mandelbox);
        mandelbox.getTransform().scalingDeterminant = 1 / 100e3;
        const ringsUniforms = createAnomalyRings(mandelbox.getTransform(), mandelbox.getBoundingRadius());

        const mandelboxPP = new CelestialBodyUberShaderPass(
            {
                transform: mandelbox.getTransform(),
                boundingRadius: mandelbox.getBoundingRadius() * mandelbox.getTransform().scalingDeterminant,
                emitsLight: false,
            },
            { rings: ringsUniforms },
            { stellarObjects: [light], shadowCasters: [] },
            depthRendererManager,
            scene,
        );

        setupPP(mandelboxPP);

        return mandelbox.getTransform();
    }

    /** @returns Transform of the XR-scale Sierpinski pyramid. */
    function createSierpinskiPyramid(): TransformNode {
        const sierpinskiPyramidModel = generateSierpinskiPyramidModel(Math.random() * 100_000);
        const sierpinskiPyramid = new SierpinskiPyramid(sierpinskiPyramidModel, scene);
        scene.onDisposeObservable.add(() => {
            sierpinskiPyramid.dispose();
        });
        sierpinskiPyramid.getTransform().scalingDeterminant = 1 / 100e3;
        const ringsUniforms = createAnomalyRings(
            sierpinskiPyramid.getTransform(),
            sierpinskiPyramid.getBoundingRadius(),
        );

        const sierpinskiPyramidPP = new CelestialBodyUberShaderPass(
            {
                transform: sierpinskiPyramid.getTransform(),
                boundingRadius:
                    sierpinskiPyramid.getBoundingRadius() * sierpinskiPyramid.getTransform().scalingDeterminant,
                emitsLight: false,
            },
            { rings: ringsUniforms },
            { stellarObjects: [light], shadowCasters: [] },
            depthRendererManager,
            scene,
        );

        setupPP(sierpinskiPyramidPP);

        return sierpinskiPyramid.getTransform();
    }

    /** @returns Transform of the XR-scale Menger sponge. */
    function createMengerSponge(): TransformNode {
        const mengerSpongeModel = generateMengerSpongeModel(Math.random() * 100_000);
        const mengerSponge = new MengerSponge(mengerSpongeModel, scene, depthRendererManager);
        setupAnomaly(mengerSponge);
        mengerSponge.getTransform().scalingDeterminant = 1 / 100e3;
        const ringsUniforms = createAnomalyRings(mengerSponge.getTransform(), mengerSponge.getBoundingRadius());

        const mengerSpongePP = new CelestialBodyUberShaderPass(
            {
                transform: mengerSponge.getTransform(),
                boundingRadius: mengerSponge.getBoundingRadius() * mengerSponge.getTransform().scalingDeterminant,
                emitsLight: false,
            },
            { rings: ringsUniforms },
            { stellarObjects: [light], shadowCasters: [] },
            depthRendererManager,
            scene,
        );

        setupPP(mengerSpongePP);

        return mengerSponge.getTransform();
    }

    /**
     * Registers animation and scene ownership for an XR anomaly.
     * @param anomaly Fractal content owned by the scene.
     */
    function setupAnomaly(anomaly: Readonly<{ update(deltaSeconds: Seconds): void; dispose(): void }>): void {
        scene.onBeforeRenderObservable.add(() => {
            anomaly.update(getDeltaSeconds(engine));
        });
        scene.onDisposeObservable.add(() => {
            anomaly.dispose();
        });
    }

    /**
     * Keeps the effect attached to existing and newly added XR cameras.
     * @param pp - Post-process to attach and update.
     */
    function setupPP(pp: CelestialBodyUberShaderPass): void {
        scene.cameras.forEach((cam) => cam.attachPostProcess(pp.get()));
        scene.onNewCameraAddedObservable.add((cam) => {
            cam.attachPostProcess(pp.get());
        });

        scene.onBeforeRenderObservable.add(() => {
            const deltaSeconds = getDeltaSeconds(engine);
            pp.update(deltaSeconds);
        });
    }

    const sceneType = urlParams.get("fractal");

    if (sceneType === "mandelbulb") {
        createMandelbulb();
    } else if (sceneType === "julia") {
        createJulia();
    } else if (sceneType === "mandelbox") {
        createMandelbox();
    } else if (sceneType === "pyramid") {
        createSierpinskiPyramid();
    } else {
        createMengerSponge();
    }

    await Promise.all(ringsReadyPromises);

    const xr = await scene.createDefaultXRExperienceAsync();

    const xrCamera = xr.baseExperience.camera;
    xrCamera.setTransformationFromNonVRCamera(camera, true);

    scene.onBeforeCameraRenderObservable.add((cam) => {
        depthRendererManager.setActiveCamera(cam);
    });

    return scene;
}
