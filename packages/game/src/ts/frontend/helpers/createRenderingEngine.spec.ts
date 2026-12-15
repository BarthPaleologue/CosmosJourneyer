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

const { initAsync, dispose } = vi.hoisted(() => ({
    initAsync: vi.fn<() => Promise<void>>(),
    dispose: vi.fn(),
}));

// eslint-disable-next-line cosmos/test-observable-behavior -- jsdom cannot initialize WebGPU. Simulate adapter failure to verify the diagnostic and release of the unusable engine.
vi.mock("@babylonjs/core/Engines/webgpuEngine", () => ({
    WebGPUEngine: class {
        useReverseDepthBuffer = false;
        readonly initAsync = initAsync;
        readonly dispose = dispose;
    },
}));

describe("createRenderingEngine", () => {
    beforeEach(() => {
        initAsync.mockReset();
        initAsync.mockResolvedValue(undefined);
        dispose.mockClear();
    });

    it("returns an initialized engine with reversed depth", async () => {
        const result = await createRenderingEngine(document.createElement("canvas"));
        expect(result).toMatchObject({ success: true, value: { useReverseDepthBuffer: true } });
        expect(initAsync).toHaveBeenCalledOnce();
        expect(dispose).not.toHaveBeenCalled();
    });

    it("releases the engine and reports an adapter initialization failure", async () => {
        const cause = new Error("No WebGPU adapter");
        initAsync.mockRejectedValueOnce(cause);
        const result = await createRenderingEngine(document.createElement("canvas"));
        expect(result.success ? undefined : result.error.cause).toBe(cause);
        expect(dispose).toHaveBeenCalledOnce();
    });
});
