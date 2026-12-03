import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { InternalTexture, InternalTextureSource } from "@babylonjs/core/Materials/Textures/internalTexture";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import { Scene } from "@babylonjs/core/scene";
import { expect, it, vi } from "vitest";

import { enableHardwareDepthView } from "./hardwareDepthView";

it("displays the camera's depth across camera changes and resizes, bypassing camera effects", async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const firstCamera = new FreeCamera("first", Vector3.Zero(), scene);
    const secondCamera = new FreeCamera("second", Vector3.Zero(), scene);
    const existingPostProcess = new PostProcess("existing", "pass", { camera: secondCamera });
    const applyExistingEffect = vi.fn();
    existingPostProcess.onApplyObservable.add(applyExistingEffect);
    const depthTextures: Array<InternalTexture | null> = [];
    vi.spyOn(engine, "setDepthStencilTexture").mockImplementation((_channel, _uniform, target) => {
        depthTextures.push(target?.depthStencilTexture ?? null);
    });
    vi.spyOn(engine, "createDepthStencilTexture").mockImplementation(() => {
        return new InternalTexture(engine, InternalTextureSource.DepthStencil);
    });
    const renderWidth = vi.spyOn(engine, "getRenderWidth");
    let activeCamera = firstCamera;
    scene.onBeforeRenderObservable.add(() => {
        scene.activeCamera = activeCamera;
    });

    try {
        await enableHardwareDepthView(scene);
        await scene.whenReadyAsync();

        const sceneDepthTextures: Array<InternalTexture | null> = [];
        scene.onBeforeDrawPhaseObservable.add(() => {
            sceneDepthTextures.push(engine._currentRenderTarget?.depthStencilTexture ?? null);
        });

        scene.render();
        activeCamera = secondCamera;
        scene.render();
        renderWidth.mockReturnValue(engine.getRenderWidth(true) + 32);
        engine.onResizeObservable.notifyObservers(engine);
        scene.render();

        expect(depthTextures).toHaveLength(3);
        for (const [index, texture] of depthTextures.entries()) {
            expect(texture).toBeInstanceOf(InternalTexture);
            expect(texture).toBe(sceneDepthTextures[index]);
        }
        expect(depthTextures[0]).toBe(depthTextures[1]);
        expect(depthTextures[2]).not.toBe(depthTextures[1]);
        expect(applyExistingEffect).not.toHaveBeenCalled();
        expect(firstCamera.outputRenderTarget).toBeNull();
        expect(secondCamera.outputRenderTarget).toBeNull();
        expect(scene.postProcessesEnabled).toBe(true);
    } finally {
        scene.dispose();
        engine.dispose();
    }
});
