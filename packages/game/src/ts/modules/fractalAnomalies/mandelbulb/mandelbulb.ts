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

import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Meters } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import type { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";

import { FractalProxy } from "../fractalProxy";
import distanceEstimator from "./mandelbulb.glsl";
import type { MandelbulbContentModel } from "./mandelbulbModel";

export class Mandelbulb {
    private readonly proxy: FractalProxy;

    constructor(model: DeepReadonly<MandelbulbContentModel>, scene: Scene, depthRendererManager: DepthRendererManager) {
        this.proxy = new FractalProxy(
            model,
            {
                source: `#define FRACTAL_PALETTE\n${distanceEstimator}`,
                color: model.accentColor,
                parameters: {
                    uniforms: ["mandelbulb_power"],
                    bind: (effect) => {
                        effect.setFloat("mandelbulb_power", model.power);
                    },
                },
            },
            scene,
            depthRendererManager,
        );
    }

    getTransform(): Mesh {
        return this.proxy.getTransform();
    }

    getBoundingRadius(): Meters {
        return this.proxy.getBoundingRadius();
    }

    update(deltaSeconds: number): void {
        this.proxy.update(deltaSeconds);
    }

    dispose(): void {
        this.proxy.dispose();
    }
}
