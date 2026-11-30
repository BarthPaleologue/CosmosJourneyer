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

import { expect, it, vi } from "vitest";

import { createRenderingEngine } from "./createRenderingEngine";

const { initialize } = vi.hoisted(() => ({ initialize: vi.fn<() => void>() }));

vi.mock("@babylonjs/core/Engines/engine", () => ({
    Engine: class {
        constructor() {
            initialize();
        }
    },
}));

it("returns the cause when Babylon fails to initialize WebGL", () => {
    const cause = new Error("WebGL not supported");
    initialize.mockImplementationOnce(() => {
        throw cause;
    });
    const result = createRenderingEngine(document.createElement("canvas"));
    expect(result.success ? undefined : result.error.cause).toBe(cause);
});
