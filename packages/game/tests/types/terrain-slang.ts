//  This file is part of Cosmos Journeyer
//  SPDX-License-Identifier: AGPL-3.0-only

import type { StorageBuffer } from "@babylonjs/core/Buffers/storageBuffer";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

import type { SlangStorageBuffers } from "@/frontend/helpers/slangComputeBindings";

import source, { code, reflection } from "@shaders/compute/terrain/buildTerrainChunk.slang";
import type { BindingName, EntryPointName } from "@shaders/compute/terrain/buildTerrainChunk.slang";

/**
 * Check the generated shader contract during independent TypeScript validation.
 * @param storage Correct buffer category for this shader.
 * @param uniform Incorrect buffer category for a negative assertion.
 */
export function checkTerrainShaderTypes(storage: StorageBuffer, uniform: UniformBuffer): void {
    source satisfies string;
    code satisfies string;
    "normals" satisfies BindingName;
    "main" satisfies EntryPointName;
    reflection.entryPoints[0].threadGroupSize satisfies readonly [number, number, 1];
    type Buffers = SlangStorageBuffers<typeof reflection>;
    ({ positions: storage, normals: storage, params: storage }) satisfies Buffers;
    // @ts-expect-error The shader declares "normals".
    "normal" satisfies BindingName;
    // @ts-expect-error The shader declares "main".
    "compute" satisfies EntryPointName;
    // @ts-expect-error Every declared resource must be supplied.
    ({ positions: storage, params: storage }) satisfies Buffers;
    // @ts-expect-error StructuredBuffer requires a Babylon storage buffer.
    ({ positions: storage, normals: uniform, params: storage }) satisfies Buffers;
}
