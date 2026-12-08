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

import { DepthRendererManager } from "../helpers/depthRendererManager";
import type { LensFlareSource } from "../helpers/stellarLightSystem";
import { ColorCorrection } from "./colorCorrection";
import { LensFlarePostProcess } from "./lensFlarePostProcess";
import type { LensFlareConfiguration } from "./lensFlarePostProcess";

export type ImageProcessingEffects = {
    readonly effects: ReadonlyArray<PostProcessRenderEffect>;
    readonly lensFlare: LensFlarePostProcess;
};

type ImageProcessingOptions = {
    depthRendererManager: DepthRendererManager;
    lensFlareSources: ReadonlyArray<Readonly<LensFlareSource>>;
};

/**
 * Attaches the game's image processing after the cameras' existing scene passes.
 * @param scene The scene owning the pipeline.
 * @param cameras The cameras sharing the pipeline.
 * @param options The existing depth renderer manager and lens flare emitters.
 */
export function attachImageProcessingPipeline(
    scene: Scene,
    cameras: ReadonlyArray<Camera>,
    options?: Readonly<Partial<ImageProcessingOptions>>,
): void {
    const lensFlareSources = options?.lensFlareSources ?? [];
    const lensFlareConfiguration =
        lensFlareSources.length > 0
            ? {
                  sources: lensFlareSources,
                  depthRendererManager: options?.depthRendererManager ?? new DepthRendererManager(scene),
              }
            : null;
    const { effects } = createImageProcessingEffects(scene, lensFlareConfiguration);
    const manager = scene.postProcessRenderPipelineManager;
    const pipeline = new PostProcessRenderPipeline(scene.getEngine(), "imageProcessingPipeline");
    for (const effect of effects) {
        pipeline.addEffect(effect);
    }

    manager.addPipeline(pipeline);
    manager.attachCamerasToRenderPipeline(pipeline.name, [...cameras]);

    scene.onCameraRemovedObservable.add((camera) => {
        // Camera.dispose() would otherwise dispose the passes shared by the remaining cameras.
        if (pipeline.cameras.includes(camera)) {
            manager.detachCamerasFromRenderPipeline(pipeline.name, camera);
        }
    });

    scene.onDisposeObservable.addOnce(() => {
        manager.detachCamerasFromRenderPipeline(pipeline.name, [...pipeline.cameras]);
        manager.removePipeline(pipeline.name);
        for (const effect of effects) {
            for (const pass of effect.getPostProcesses() ?? []) {
                pass.dispose();
            }
        }
    });
}

/**
 * @param scene The scene supplying linear HDR to the pipeline.
 * @param lensFlareConfiguration Initial emitters and their occlusion depth, or null for a pass-through.
 * @returns The effects in render order and the lens flare whose emitters can change.
 */
export function createImageProcessingEffects(
    scene: Scene,
    lensFlareConfiguration: Readonly<LensFlareConfiguration> | null,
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

    const lensFlare = new LensFlarePostProcess(scene, lensFlareConfiguration);
    const effects = [
        bloom,
        new PostProcessRenderEffect(engine, "lensFlareRenderEffect", () => lensFlare.get()),
        new PostProcessRenderEffect(engine, "colorCorrectionRenderEffect", () => colorCorrection.get()),
        new PostProcessRenderEffect(engine, "fxaaRenderEffect", () => fxaa),
    ];
    return { effects, lensFlare };
}
