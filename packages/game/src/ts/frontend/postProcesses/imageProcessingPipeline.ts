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

import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent";

import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { BloomEffect } from "@babylonjs/core/PostProcesses/bloomEffect";
import { FxaaPostProcess } from "@babylonjs/core/PostProcesses/fxaaPostProcess";
import { PostProcessRenderEffect } from "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderEffect";
import { PostProcessRenderPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipeline";
import type { Scene } from "@babylonjs/core/scene";

import type { DepthRendererManager } from "../helpers/depthRendererManager";
import type { LensFlareSource } from "../helpers/stellarLightSystem";
import { ColorCorrection } from "./colorCorrection";
import { LensFlarePostProcess } from "./lensFlarePostProcess";

export type ImageProcessingEffects = {
    readonly effects: ReadonlyArray<PostProcessRenderEffect>;
    readonly lensFlare: LensFlarePostProcess;
};

/**
 * Attaches the game's image processing after the camera's existing scene passes.
 * @param camera The camera receiving the pipeline.
 * @param depthRendererManager Supplies depth for lens flare occlusion.
 * @param lensFlareSources Emitters for the lens flare pass.
 */
export function attachImageProcessingPipeline(
    camera: Camera,
    depthRendererManager: DepthRendererManager,
    lensFlareSources: ReadonlyArray<Readonly<LensFlareSource>>,
): void {
    const scene = camera.getScene();
    const pipeline = new PostProcessRenderPipeline(scene.getEngine(), "imageProcessingPipeline");
    const { effects } = createImageProcessingEffects(scene, depthRendererManager, lensFlareSources);
    for (const effect of effects) {
        pipeline.addEffect(effect);
    }

    scene.postProcessRenderPipelineManager.addPipeline(pipeline);
    scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline(pipeline.name, [camera]);
}

/**
 * @param scene The scene supplying linear HDR to the pipeline.
 * @param depthRendererManager Supplies depth for lens flare occlusion.
 * @param lensFlareSources Initial emitters for the lens flare pass.
 * @returns The effects in render order and the lens flare whose emitters can change.
 */
export function createImageProcessingEffects(
    scene: Scene,
    depthRendererManager: DepthRendererManager,
    lensFlareSources: ReadonlyArray<Readonly<LensFlareSource>>,
): ImageProcessingEffects {
    const engine = scene.getEngine();
    const colorCorrection = new ColorCorrection("colorCorrection", scene);
    const fxaa = new FxaaPostProcess(
        "fxaa",
        1,
        null,
        Texture.BILINEAR_SAMPLINGMODE,
        engine,
        false,
        Constants.TEXTURETYPE_HALF_FLOAT,
    );
    const bloom = new BloomEffect(scene, 1.0, 0.05, 16, Constants.TEXTURETYPE_HALF_FLOAT);
    bloom.threshold = 0.0;

    const lensFlare = new LensFlarePostProcess(lensFlareSources, depthRendererManager, scene);
    const effects = [
        bloom,
        new PostProcessRenderEffect(engine, "lensFlareRenderEffect", () => lensFlare.get()),
        new PostProcessRenderEffect(engine, "colorCorrectionRenderEffect", () => colorCorrection.get()),
        new PostProcessRenderEffect(engine, "fxaaRenderEffect", () => fxaa),
    ];
    return { effects, lensFlare };
}
