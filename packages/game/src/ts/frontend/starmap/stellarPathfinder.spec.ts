import { lightYears } from "@cosmos-journeyer/physics";
import { describe, expect, it } from "vitest";

import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { StellarPathfinder } from "./stellarPathfinder";

describe("StellarPathfinder itineraries", () => {
    const start = { starSectorX: 70, starSectorY: -10, starSectorZ: 65, localX: 0, localY: 0, localZ: 0 };
    const stop = { ...start, localX: 0.1 };
    const destination = { ...start, localX: 0.2 };

    it("returns the start, intermediate stop and destination in travel order", () => {
        const backend = new UniverseBackend(new SystemEntityBackend());
        const systems = [start, stop, destination];
        for (const coordinates of systems) {
            backend.registerAuthoredSystem({ ...getLoneStarSystem().system, coordinates });
        }
        const pathfinder = new StellarPathfinder(backend);
        const jumpRange = lightYears(2.1);
        pathfinder.init(start, destination, jumpRange);

        pathfinder.update();
        pathfinder.update();
        pathfinder.update();

        expect(pathfinder.getPath()).toEqual({ success: true, value: systems });
    });

    it("does not return an itinerary without a jump", () => {
        const pathfinder = new StellarPathfinder(new UniverseBackend(new SystemEntityBackend()));
        pathfinder.init(start, start, lightYears(1));
        pathfinder.update();

        expect(pathfinder.getPath().success).toBe(false);
    });
});
