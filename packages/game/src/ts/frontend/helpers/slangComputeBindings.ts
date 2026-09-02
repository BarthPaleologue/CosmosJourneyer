//  This file is part of Cosmos Journeyer
//  SPDX-License-Identifier: AGPL-3.0-only

import type { StorageBuffer } from "@babylonjs/core/Buffers/storageBuffer";
import type { ComputeShader } from "@babylonjs/core/Compute/computeShader";
import type { ComputeBindingMapping } from "@babylonjs/core/Engines/Extensions/engine.computeShader";

type SlangBindings = {
    readonly parameters: ReadonlyArray<{
        readonly name: string;
        readonly binding: { readonly index: number; readonly space?: number };
        readonly type: { readonly kind: string; readonly baseShape?: string };
    }>;
};

export type SlangStorageBuffers<Reflection extends SlangBindings> = {
    [Parameter in Reflection["parameters"][number] as Parameter["name"]]: Parameter["type"] extends {
        kind: "resource";
        baseShape: "structuredBuffer";
    }
        ? StorageBuffer
        : never;
};

/**
 * Maps validated Slang descriptor slots to Babylon binding locations.
 * @param reflection The generated shader reflection.
 * @returns The descriptor groups and indices Babylon uses to bind resources.
 */
export function createComputeBindingMappingFromSlang(reflection: SlangBindings): ComputeBindingMapping {
    return Object.fromEntries(
        reflection.parameters.map(({ name, binding }) => [name, { group: binding.space ?? 0, binding: binding.index }]),
    );
}

/**
 * Applies a set of storage buffers checked against the shader's generated interface.
 * @param shader The receiving Babylon compute shader.
 * @param buffers The storage buffers by reflected binding name.
 */
export function bindStorageBuffers(shader: ComputeShader, buffers: Readonly<Record<string, StorageBuffer>>): void {
    for (const [name, buffer] of Object.entries(buffers)) {
        shader.setStorageBuffer(name, buffer);
    }
}
