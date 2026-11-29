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

import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Effect } from "@babylonjs/core/Materials/effect";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { GasPlanetProceduralColorPalette } from "@cosmos-journeyer/universe-model";

import {
    setStellarObjectUniforms,
    StellarObjectUniformNames,
} from "@/frontend/postProcesses/uniforms/stellarObjectUniforms";

import surfaceMaterialFragment from "@shaders/gasPlanetMaterial/fragment.glsl";
import surfaceMaterialVertex from "@shaders/gasPlanetMaterial/vertex.glsl";

const GasPlanetMaterialUniformNames = {
    WORLD: "world",
    VIEW_PROJECTION: "viewProjection",
    CAMERA_POSITION: "cameraPosition",
    SEED: "seed",
    TIME: "time",
    COLOR1: "color1",
    COLOR2: "color2",
    COLOR3: "color3",
    COLOR_SHARPNESS: "colorSharpness",
} as const;

export class GasPlanetProceduralMaterial {
    private readonly material: ShaderMaterial;
    private elapsedSeconds = seconds(0);

    constructor(
        planetName: string,
        seed: number,
        colorPalette: DeepReadonly<GasPlanetProceduralColorPalette>,
        scene: Scene,
    ) {
        const shaderName = "gasPlanetMaterial";
        if (Effect.ShadersStore[`${shaderName}FragmentShader`] === undefined) {
            Effect.ShadersStore[`${shaderName}FragmentShader`] = surfaceMaterialFragment;
        }
        if (Effect.ShadersStore[`${shaderName}VertexShader`] === undefined) {
            Effect.ShadersStore[`${shaderName}VertexShader`] = surfaceMaterialVertex;
        }

        this.material = new ShaderMaterial(`${planetName}GasSurfaceColor`, scene, shaderName, {
            attributes: ["position", "normal"],
            uniforms: [...Object.values(GasPlanetMaterialUniformNames), ...Object.values(StellarObjectUniformNames)],
        });

        this.material.setFloat(GasPlanetMaterialUniformNames.SEED, seed);

        this.material.setColor3(GasPlanetMaterialUniformNames.COLOR1, colorPalette.color1);
        this.material.setColor3(GasPlanetMaterialUniformNames.COLOR2, colorPalette.color2);
        this.material.setColor3(GasPlanetMaterialUniformNames.COLOR3, colorPalette.color3);

        this.material.setFloat(GasPlanetMaterialUniformNames.COLOR_SHARPNESS, colorPalette.colorSharpness);

        const tempCameraPosition = new Vector3();
        this.material.onBindObservable.add((mesh) => {
            const activeCamera = mesh.getScene().activeCamera;
            if (activeCamera === null) {
                console.warn("No active camera in the scene");
                return;
            }

            const floatingOriginEnabled = scene.floatingOriginMode;
            this.material
                .getEffect()
                .setVector3(
                    GasPlanetMaterialUniformNames.CAMERA_POSITION,
                    floatingOriginEnabled
                        ? Vector3.ZeroReadOnly
                        : activeCamera.getWorldMatrix().getTranslationToRef(tempCameraPosition),
                );
        });
    }

    public update(stellarObjects: ReadonlyArray<DirectionalLight>, deltaSeconds: Seconds): void {
        this.elapsedSeconds = seconds(this.elapsedSeconds + deltaSeconds);

        this.material.onBindObservable.addOnce(() => {
            setStellarObjectUniforms(this.material.getEffect(), stellarObjects);
            this.material.getEffect().setFloat(GasPlanetMaterialUniformNames.TIME, this.elapsedSeconds % 100000);
        });
    }

    get(): ShaderMaterial {
        return this.material;
    }

    dispose(): void {
        this.material.dispose();
    }
}
