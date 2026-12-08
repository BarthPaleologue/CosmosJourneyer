import { vi } from "vitest";

import type { ITerrainSystem } from "@/frontend/universe/planets/telluricPlanet/terrain/system/terrainSystem";
import { makeTaskId } from "@/frontend/universe/planets/telluricPlanet/terrain/system/terrainSystem";

/**
 * Creates a fully typed terrain system stand-in whose methods are spies.
 * @returns A complete `ITerrainSystem` implementation.
 */
export function createTestTerrainSystem(): ITerrainSystem {
    return {
        requestChunk: vi.fn(),
        getChunkOutput: vi.fn(),
        requestHeights: vi.fn(() => makeTaskId("test")),
        getHeightsOutput: vi.fn(),
        update: vi.fn(),
        reset: vi.fn(),
    };
}
