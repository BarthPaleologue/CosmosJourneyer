import type { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { InternalTexture, InternalTextureSource } from "@babylonjs/core/Materials/Textures/internalTexture";
import { onTestFinished, vi } from "vitest";

/**
 * Allows render targets to retain distinct depth attachments in a headless scene.
 * @param engine Null renderer used by the scene.
 */
export function enableTestDepthTextures(engine: NullEngine): void {
    const createDepthTexture = vi
        .spyOn(engine, "createDepthStencilTexture")
        .mockImplementation(() => new InternalTexture(engine, InternalTextureSource.DepthStencil));
    onTestFinished(() => {
        createDepthTexture.mockRestore();
    });
}
