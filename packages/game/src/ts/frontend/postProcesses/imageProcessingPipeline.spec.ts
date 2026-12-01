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
import { expect, it, vi } from "vitest";

import { attachImageProcessingPipeline } from "./imageProcessingPipeline";

it("attaches the image passes to each camera without preparing depth maps when there are no emitters", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const cameras = [new FreeCamera("pilot", Vector3.Zero(), scene), new FreeCamera("observer", Vector3.Zero(), scene)];
    const enableDepthRenderer = vi.spyOn(scene, "enableDepthRenderer");

    try {
        attachImageProcessingPipeline(scene, cameras);

        for (const camera of cameras) {
            const passes = camera._postProcesses.filter((pass) => pass !== null).map((pass) => pass.name);
            expect(passes.slice(-4)).toEqual(["bloomMerge", "lensFlare", "colorCorrection", "fxaa"]);
        }
        expect(enableDepthRenderer).not.toHaveBeenCalled();
    } finally {
        scene.dispose();
        engine.dispose();
    }
});

it("keeps shared image passes alive when one camera is disposed and releases them with the scene", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const camera = new FreeCamera("pilot", Vector3.Zero(), scene);
    const observer = new FreeCamera("observer", Vector3.Zero(), scene);

    try {
        attachImageProcessingPipeline(scene, [camera, observer]);
        const lensFlare = observer._postProcesses.find((pass) => pass?.name === "lensFlare");
        if (lensFlare === undefined || lensFlare === null) {
            throw new Error("Expected the lens flare pass");
        }
        expect(camera._postProcesses).toContain(lensFlare);
        const dispose = vi.spyOn(lensFlare, "dispose");

        camera.dispose();
        expect(dispose).not.toHaveBeenCalled();
        expect(observer._postProcesses).toContain(lensFlare);

        scene.dispose();
        expect(dispose).toHaveBeenCalledTimes(1);
    } finally {
        engine.dispose();
    }
});
