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

import { Engine } from "@babylonjs/core/Engines/engine";
import { err, ok } from "@cosmos-journeyer/typescript";
import type { Result } from "@cosmos-journeyer/typescript";

/**
 * Creates the renderer with the depth convention assumed by the game's shaders.
 * @param canvas Canvas that owns the WebGL context.
 * @returns The initialized engine or an error explaining why it could not start.
 */
export function createRenderingEngine(canvas: HTMLCanvasElement): Result<Engine, Error> {
    let engine: Engine;
    try {
        engine = new Engine(canvas, true, {
            // The screenshot feature reads from the drawing buffer.
            preserveDrawingBuffer: true,
            doNotHandleContextLost: true,
            useHighPrecisionMatrix: true,
            stencil: false,
            useReverseDepthBuffer: true,
            useNDCHalfZRange: true,
        });
    } catch (cause) {
        return err(
            new Error("Could not initialize WebGL. Cosmos Journeyer requires WebGL 2 with EXT_clip_control.", {
                cause,
            }),
        );
    }

    if (engine.webGLVersion !== 2 || !engine.isNDCHalfZRange) {
        engine.dispose();
        return err(new Error("Cosmos Journeyer requires WebGL 2 with EXT_clip_control."));
    }

    if (!engine.getCaps().textureFloatRender) {
        engine.dispose();
        return err(new Error("Cosmos Journeyer requires 32-bit floating-point render targets for depth effects."));
    }

    return ok(engine);
}
