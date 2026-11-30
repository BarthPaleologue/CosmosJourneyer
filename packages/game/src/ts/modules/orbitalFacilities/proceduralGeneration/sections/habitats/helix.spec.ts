import { km2ToM2, squareMeters } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import { describe, expect, it } from "vitest";

import type { HelixHabitatModel } from "@/modules/orbitalFacilities/sections/habitats/helix";

import { generateHelixHabitatModel } from "./helix";

describe("generateHelixHabitatModel", () => {
    const glennRisingSeed = 3654.0612036614034;
    const largeHabitatSurface = { housing: km2ToM2(500), agriculture: km2ToM2(38) };
    const pathLength = (model: DeepReadonly<HelixHabitatModel>) =>
        model.turnCount * Math.hypot(2 * Math.PI * model.radius, model.pitch);

    it("keeps the seeded thickness for a short path", () => {
        const model = generateHelixHabitatModel(glennRisingSeed, {
            housing: km2ToM2(75),
            agriculture: km2ToM2(23),
        });

        expect(model.sectionHeight).toBe(model.deltaRadius);
    });

    it("keeps the seeded thickness when the path is exactly 150 km", () => {
        const model = generateHelixHabitatModel(glennRisingSeed, {
            housing: squareMeters(340_839_275.0139489),
            agriculture: squareMeters(0),
        });

        expect(pathLength(model)).toBe(150_000);
        expect(model.sectionHeight).toBe(model.deltaRadius);
    });

    it("thickens a long helix while preserving the area and separating adjacent strands", () => {
        const model = generateHelixHabitatModel(glennRisingSeed, largeHabitatSurface);
        const { radius, sectionHeight, turnCount, pitch, helixCount } = model;

        expect(sectionHeight).toBe(model.deltaRadius * 2);
        expect(pathLength(model)).toBeLessThanOrEqual(150_000);
        expect(sectionHeight).toBeLessThan(pitch / helixCount);
        const suppliedArea = 2 * Math.PI * radius * sectionHeight * turnCount * helixCount;
        expect(suppliedArea / km2ToM2(538)).toBeCloseTo(1);
    });

    it("thickens a four-strand habitat when there is room between turns", () => {
        const model = generateHelixHabitatModel(0, largeHabitatSurface);

        expect(model.helixCount).toBe(4);
        expect(model.sectionHeight).toBe(model.deltaRadius * 2);
        expect(pathLength(model)).toBeLessThanOrEqual(150_000);
        expect(model.sectionHeight).toBeLessThan(model.pitch / model.helixCount);
    });

    it("keeps adjacent strands separate when the path target cannot be reached", () => {
        const model = generateHelixHabitatModel(0, { housing: km2ToM2(3_000), agriculture: km2ToM2(0) });

        // A seventh row would reach 150 km but would intersect its neighboring strand.
        expect(model.sectionHeight).toBe(model.deltaRadius * 6);
        expect(pathLength(model)).toBeGreaterThan(150_000);
        expect(model.sectionHeight).toBeLessThan(model.pitch / model.helixCount);
    });
});
