import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";

import { ProceduralSpotLightInstances } from "./spotLight";

it("keeps a spotlight's configured intensity when it aims beyond its range", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        const spotlights = new ProceduralSpotLightInstances(Math.PI / 2, scene);
        spotlights.setInstances([
            {
                rootPosition: Vector3.Zero(),
                lookAtTarget: new Vector3(20, 1, 0),
                color: Color3.White(),
                range: 10,
                intensity: 500,
            },
        ]);

        expect(spotlights.lights[0]?.intensity).toBe(500);
    } finally {
        scene.dispose();
        engine.dispose();
    }
});
