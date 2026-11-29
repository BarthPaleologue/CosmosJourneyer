//  This file is part of Cosmos Journeyer
//
//  Copyright (C) 2024 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>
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

import { Effect } from "@babylonjs/core/Materials/effect";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { seconds } from "@cosmos-journeyer/physics";
import type { Kelvin, LinearSrgbColor, Seconds } from "@cosmos-journeyer/physics";

import { createEmptyTexture } from "@/frontend/assets/procedural/proceduralTexture";

import type { ItemPool } from "@/utils/itemPool";
import { getRgbFromTemperature } from "@/utils/specrend";

import type { StarMaterialLut } from "./starMaterialLut";

import starMaterialFragment from "@shaders/starMaterial/fragment.glsl";
import starMaterialVertex from "@shaders/starMaterial/vertex.glsl";

const StarMaterialUniformNames = {
    WORLD: "world",
    VIEW_PROJECTION: "viewProjection",
    SEED: "seed",
    STAR_COLOR: "starColor",
    TIME: "time",
};

const StarMaterialSamplerNames = {
    LUT: "lut",
};

export class StarMaterial {
    private readonly material: ShaderMaterial;
    private readonly starSeed: number;

    private readonly starColor: LinearSrgbColor;

    private elapsedSeconds = seconds(0);

    constructor(seed: number, temperature: Kelvin, starLutPool: ItemPool<StarMaterialLut>, scene: Scene) {
        const shaderName = "starMaterial";
        Effect.ShadersStore[`${shaderName}FragmentShader`] ??= starMaterialFragment;
        Effect.ShadersStore[`${shaderName}VertexShader`] ??= starMaterialVertex;

        this.material = new ShaderMaterial("starColor", scene, shaderName, {
            attributes: ["position"],
            uniforms: [...Object.values(StarMaterialUniformNames)],
            samplers: [...Object.values(StarMaterialSamplerNames)],
        });

        const emptyTexture = createEmptyTexture(scene);

        this.material.setTexture("lut", emptyTexture);
        const lut = starLutPool.get();
        if (lut.canBeSampled()) {
            this.material.setTexture(StarMaterialSamplerNames.LUT, lut.getTexture());
            emptyTexture.dispose();
        } else {
            lut.getTexture().onGeneratedObservable.addOnce(() => {
                this.material.setTexture(StarMaterialSamplerNames.LUT, lut.getTexture());
                emptyTexture.dispose();
            });
        }

        this.starSeed = seed;

        this.starColor = getRgbFromTemperature(temperature);

        this.material.onBindObservable.add(() => {
            this.material.getEffect().setFloat(StarMaterialUniformNames.TIME, this.elapsedSeconds % 100000);
            this.material.getEffect().setColor3(StarMaterialUniformNames.STAR_COLOR, this.starColor);
            this.material.getEffect().setFloat(StarMaterialUniformNames.SEED, this.starSeed);
        });

        this.material.onDisposeObservable.addOnce(() => {
            starLutPool.release(lut);
            emptyTexture.dispose();
        });
    }

    get(): ShaderMaterial {
        return this.material;
    }

    public update(deltaSeconds: Seconds): void {
        this.elapsedSeconds = seconds(this.elapsedSeconds + deltaSeconds);
    }

    dispose(): void {
        this.material.dispose();
    }
}
