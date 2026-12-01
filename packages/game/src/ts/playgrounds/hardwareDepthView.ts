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

import { Camera } from "@babylonjs/core/Cameras/camera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { EffectRenderer, EffectWrapper } from "@babylonjs/core/Materials/effectRenderer";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";

import hardwareDepthViewShader from "@shaders/hardwareDepthView.glsl";

/**
 * Presents the depth written by a canvas camera, bypassing camera post-processes for that frame.
 * @param scene - Playground scene to inspect.
 */
export async function enableHardwareDepthView(scene: Scene): Promise<void> {
    const engine = scene.getEngine();
    const compiled = Promise.withResolvers<undefined>();
    const display = new EffectWrapper({
        name: "hardwareDepthView",
        engine,
        fragmentShader: hardwareDepthViewShader,
        samplerNames: ["depthSampler"],
        uniformNames: ["inverseProjection", "nearPlane"],
        onCompiled: () => {
            compiled.resolve(undefined);
        },
        onError: (_effect, errors) => {
            compiled.reject(new Error(errors));
        },
    });
    try {
        await compiled.promise;
    } catch (error) {
        display.dispose();
        throw error;
    }

    const screen = new EffectRenderer(engine);
    const canvasSize = () => ({ width: engine.getRenderWidth(true), height: engine.getRenderHeight(true) });
    const target = new RenderTargetTexture("hardwareDepth", canvasSize(), scene, {
        type: Constants.TEXTURETYPE_HALF_FLOAT,
    });
    target.createDepthStencilTexture(0, false);
    const resizeObserver = engine.onResizeObservable.add(() => {
        target.resize(canvasSize());
        target.createDepthStencilTexture(0, false);
    });

    let frame: { camera: Camera; postProcessesEnabled: boolean } | null = null;
    const restoreFrame = (): void => {
        if (frame === null) {
            return;
        }

        frame.camera.outputRenderTarget = null;
        scene.postProcessesEnabled = frame.postProcessesEnabled;
        frame = null;
    };
    scene.onBeforeRenderObservable.add(() => {
        restoreFrame();
        const camera = scene.activeCameras?.at(-1) ?? scene.activeCamera;
        if (camera === null || camera.outputRenderTarget !== null || camera.cameraRigMode !== Camera.RIG_MODE_NONE) {
            return;
        }

        frame = { camera, postProcessesEnabled: scene.postProcessesEnabled };
        // With camera post-processes enabled, the first effect receives the geometry draw.
        scene.postProcessesEnabled = false;
        camera.outputRenderTarget = target;
    });

    const inverseProjection = new Matrix();
    display.onApplyObservable.add(() => {
        if (frame === null) {
            return;
        }

        const { camera } = frame;
        display.effect.setDepthStencilTexture("depthSampler", target);
        camera.getProjectionMatrix().invertToRef(inverseProjection);
        display.effect.setMatrix("inverseProjection", inverseProjection);
        display.effect.setFloat("nearPlane", camera.minZ);
    });
    scene.onAfterRenderObservable.add(() => {
        if (frame === null) {
            return;
        }

        try {
            engine.restoreDefaultFramebuffer();
            screen.render(display);
        } finally {
            restoreFrame();
        }
    });

    scene.onDisposeObservable.addOnce(() => {
        restoreFrame();
        engine.onResizeObservable.remove(resizeObserver);
        target.dispose();
        screen.dispose();
        display.dispose();
    });
}
