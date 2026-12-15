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

import { beforeEach, describe, expect, it, vi } from "vitest";

import { createRenderingEngine } from "./createRenderingEngine";

const { supportsClipControl, supportsFloatRender, dispose, depthFormat, readDepth, target } = vi.hoisted(() => ({
    supportsClipControl: vi.fn<() => boolean>(),
    supportsFloatRender: vi.fn<() => boolean>(),
    dispose: vi.fn(),
    depthFormat: { componentType: 0x1406, size: 32 },
    readDepth: vi.fn<() => void>(),
    target: { bound: false, disposed: false },
}));

// eslint-disable-next-line cosmos/test-observable-behavior -- jsdom cannot create a WebGL context with selectable driver capabilities. Simulate startup failures to verify the diagnostic and release of unusable engines.
vi.mock("@babylonjs/core/Engines/engine", () => ({
    Engine: class {
        readonly webGLVersion = 2;
        readonly isNDCHalfZRange: boolean;
        readonly dispose = dispose;
        readonly _gl = {
            DRAW_FRAMEBUFFER: 0x8ca9,
            DEPTH_ATTACHMENT: 0x8d00,
            FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE: 0x8211,
            FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE: 0x8216,
            FLOAT: 0x1406,
            getFramebufferAttachmentParameter(
                binding: number,
                attachment: number,
                parameter: number,
            ): number | undefined {
                if (!target.bound || binding !== this.DRAW_FRAMEBUFFER || attachment !== this.DEPTH_ATTACHMENT) {
                    return undefined;
                }
                readDepth();
                switch (parameter) {
                    case this.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE:
                        return depthFormat.componentType;
                    case this.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE:
                        return depthFormat.size;
                    default:
                        return undefined;
                }
            },
        };

        createRenderTargetTexture() {
            return {
                dispose(): void {
                    target.disposed = true;
                },
            };
        }

        bindFramebuffer(): void {
            target.bound = true;
        }

        restoreDefaultFramebuffer(): void {
            target.bound = false;
        }

        constructor(_canvas: HTMLCanvasElement, _antialias: boolean, options: { useNDCHalfZRange: boolean }) {
            this.isNDCHalfZRange = options.useNDCHalfZRange && supportsClipControl();
        }

        getCaps() {
            return { textureFloatRender: supportsFloatRender() };
        }
    },
}));

describe("createRenderingEngine", () => {
    beforeEach(() => {
        dispose.mockClear();
        readDepth.mockReset();
        supportsFloatRender.mockReturnValue(true);
        depthFormat.componentType = 0x1406;
        depthFormat.size = 32;
        target.bound = false;
        target.disposed = false;
    });

    it("starts with the half-range depth convention when the context supports it", () => {
        supportsClipControl.mockReturnValue(true);
        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result).toMatchObject({ success: true, value: { isNDCHalfZRange: true } });
        expect(dispose).not.toHaveBeenCalled();
        expect(target).toEqual({ bound: false, disposed: true });
    });

    it("releases the engine and fails startup when the half-range convention is unavailable", () => {
        supportsClipControl.mockReturnValue(false);
        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result.success ? undefined : result.error.message).toContain("EXT_clip_control");
        expect(dispose).toHaveBeenCalledOnce();
    });

    it("releases the engine and fails startup when 32-bit float rendering is unavailable", () => {
        supportsClipControl.mockReturnValue(true);
        supportsFloatRender.mockReturnValue(false);
        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result.success).toBe(false);
        expect(result.success ? undefined : result.error.message).toContain("32-bit floating-point");
        expect(dispose).toHaveBeenCalledOnce();
    });

    it.each([
        { componentType: 0x8c17, size: 32 },
        { componentType: 0x1406, size: 24 },
    ])("rejects a depth attachment with component type $componentType and $size bits", (format) => {
        supportsClipControl.mockReturnValue(true);
        Object.assign(depthFormat, format);

        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result.success ? undefined : result.error.message).toContain(
            "32-bit floating-point WebGL depth attachment",
        );
        expect(target).toEqual({ bound: false, disposed: true });
        expect(dispose).toHaveBeenCalledOnce();
    });

    it("returns a depth probe failure and releases the framebuffer and engine", () => {
        supportsClipControl.mockReturnValue(true);
        const cause = new Error("Framebuffer query failed");
        readDepth.mockImplementationOnce(() => {
            throw cause;
        });

        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result.success ? undefined : result.error.cause).toBe(cause);
        expect(target).toEqual({ bound: false, disposed: true });
        expect(dispose).toHaveBeenCalledOnce();
    });

    it("returns the cause when Babylon fails to initialize WebGL", () => {
        const cause = new Error("WebGL not supported");
        supportsClipControl.mockImplementationOnce(() => {
            throw cause;
        });
        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result.success ? undefined : result.error.cause).toBe(cause);
    });
});
