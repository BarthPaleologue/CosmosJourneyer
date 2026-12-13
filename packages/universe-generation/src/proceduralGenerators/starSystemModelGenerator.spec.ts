import { getRngFromSeed } from "@cosmos-journeyer/random";
import { describe, expect, it } from "vitest";

import { generateStarSystemModel } from "./starSystemModelGenerator";

describe("generateStarSystemModel", () => {
    it("selects every anomaly type independently of occurrence", () => {
        const coordinates = { starSectorX: 0, starSectorY: 0, starSectorZ: 0, localX: 0, localY: 0, localZ: 0 };
        const types = new Set<string>();
        for (let seed = 0; seed < 1000; seed++) {
            for (const anomaly of generateStarSystemModel(getRngFromSeed(seed), coordinates).anomalies) {
                types.add(anomaly.type);
            }
        }
        expect(types).toEqual(new Set(["mandelbulb", "mandelbox", "juliaSet", "sierpinskiPyramid", "mengerSponge"]));
    });
});
