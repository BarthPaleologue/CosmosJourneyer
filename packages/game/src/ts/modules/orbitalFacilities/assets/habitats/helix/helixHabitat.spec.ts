import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Scene } from "@babylonjs/core/scene";
import { km2ToM2, meters } from "@cosmos-journeyer/physics";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { HelixHabitat } from "./helixHabitat";

describe("HelixHabitat", () => {
    let engine: NullEngine;
    let scene: Scene;

    beforeEach(() => {
        engine = new NullEngine();
        engine.getCaps().instancedArrays = true;
        scene = new Scene(engine);
    });

    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    it("keeps a large three-helix habitat within a 16K WebGL tile mask", () => {
        const texture = new Texture(null, scene);
        const pbrTextures = { albedo: texture, normal: texture, metallicRoughness: texture, ambientOcclusion: texture };
        const habitat = new HelixHabitat(
            {
                type: "helixHabitat",
                surface: { housing: km2ToM2(500), agriculture: km2ToM2(38) },
                radius: meters(17_400),
                deltaRadius: meters(820),
                helixCount: 3,
                sectionHeight: meters(820),
                turnCount: 2,
                pitch: meters(41_760),
                helixTessellation: 275,
                attachmentTessellation: 6,
            },
            { metalPanels: pbrTextures, spaceStation: pbrTextures },
            scene,
        );

        const lightsPerBatch = 23;
        const tileRowsPerBatch = 64;
        const tileMaskHeight = Math.ceil(habitat.getLights().length / lightsPerBatch) * tileRowsPerBatch;
        expect(tileMaskHeight).toBeLessThanOrEqual(16_384);
    });
});
