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

const { supportsClipControl, supportsFloatRender, dispose } = vi.hoisted(() => ({
    supportsClipControl: vi.fn<() => boolean>(),
    supportsFloatRender: vi.fn<() => boolean>(),
    dispose: vi.fn(),
}));

// eslint-disable-next-line cosmos/test-observable-behavior -- jsdom cannot create a WebGL context with selectable driver capabilities. Simulate startup failures to verify the diagnostic and release of unusable engines.
vi.mock("@babylonjs/core/Engines/engine", () => ({
    Engine: class {
        readonly webGLVersion = 2;
        readonly isNDCHalfZRange: boolean;
        readonly dispose = dispose;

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
        supportsFloatRender.mockReturnValue(true);
    });

    it("starts with the half-range depth convention when the context supports it", () => {
        supportsClipControl.mockReturnValue(true);
        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result).toMatchObject({ success: true, value: { isNDCHalfZRange: true } });
        expect(dispose).not.toHaveBeenCalled();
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

    it("returns the cause when Babylon fails to initialize WebGL", () => {
        const cause = new Error("WebGL not supported");
        supportsClipControl.mockImplementationOnce(() => {
            throw cause;
        });
        const result = createRenderingEngine(document.createElement("canvas"));
        expect(result.success ? undefined : result.error.cause).toBe(cause);
    });
});
