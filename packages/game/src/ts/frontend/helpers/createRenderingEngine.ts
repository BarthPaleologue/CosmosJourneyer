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

import "@babylonjs/core/Engines/WebGPU/Extensions/";

import glslangScriptUrl from "@babylonjs/core/assets/glslang/glslang.js?url";
import glslangWasmUrl from "@babylonjs/core/assets/glslang/glslang.wasm?url";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { NodeMaterial } from "@babylonjs/core/Materials/Node/nodeMaterial";
import { err, ok } from "@cosmos-journeyer/typescript";
import type { Result } from "@cosmos-journeyer/typescript";

import twgslScriptUrl from "@/utils/TWGSL/twgsl.js?url";
import twgslWasmUrl from "@/utils/TWGSL/twgsl.wasm?url";

/**
 * Creates the WebGPU renderer with the depth convention assumed by the game's shaders.
 * @param canvas Canvas that owns the WebGPU context.
 * @returns The initialized engine or an error explaining why it could not start.
 */
export async function createRenderingEngine(canvas: HTMLCanvasElement): Promise<Result<WebGPUEngine, Error>> {
    let engine: WebGPUEngine | undefined;
    try {
        engine = new WebGPUEngine(canvas, {
            antialias: true,
            useHighPrecisionMatrix: true,
            doNotHandleContextLost: true,
            stencil: false,
            setMaximumLimits: true,
        });
        await engine.initAsync(
            { jsPath: glslangScriptUrl, wasmPath: glslangWasmUrl },
            { jsPath: twgslScriptUrl, wasmPath: twgslWasmUrl },
        );
    } catch (cause) {
        engine?.dispose();
        return err(
            new Error("Could not initialize WebGPU. Cosmos Journeyer requires a working WebGPU adapter.", { cause }),
        );
    }

    engine.useReverseDepthBuffer = true;
    NodeMaterial.UseNativeShaderLanguageOfEngine = true;
    return ok(engine);
}
