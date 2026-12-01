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

import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";

import { DepthRendererManager } from "../helpers/depthRendererManager";
import { attachImageProcessingPipeline } from "./imageProcessingPipeline";

it("attaches lens flare between bloom and color correction even without emitters", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const camera = new FreeCamera("camera", Vector3.Zero(), scene);
    const depthRendererManager = new DepthRendererManager(scene);

    try {
        attachImageProcessingPipeline(camera, depthRendererManager, []);

        const passes = camera._postProcesses.filter((pass) => pass !== null).map((pass) => pass.name);
        expect(passes.slice(-4)).toEqual(["bloomMerge", "lensFlare", "colorCorrection", "fxaa"]);
    } finally {
        depthRendererManager.dispose();
        scene.dispose();
        engine.dispose();
    }
});
