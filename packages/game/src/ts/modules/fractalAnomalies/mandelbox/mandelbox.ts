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
import distanceEstimator from "./mandelbox.glsl";
import type { MandelboxContentModel } from "./mandelboxModel";

export class Mandelbox {
    private readonly proxy: FractalProxy;

    constructor(model: DeepReadonly<MandelboxContentModel>, scene: Scene, depthRendererManager: DepthRendererManager) {
        this.proxy = new FractalProxy(
            model,
            {
                source: distanceEstimator,
                color: model.color,
                parameters: {
                    uniforms: ["mandelbox_mr2", "mandelbox_spread"],
                    bind: (effect) => {
                        effect.setFloat("mandelbox_mr2", model.mr2);
                        effect.setFloat("mandelbox_spread", model.spread);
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
