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

import { Material } from "@babylonjs/core/Materials/material";
import { NodeMaterial } from "@babylonjs/core/Materials/Node/nodeMaterial";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import {
    add,
    builtinAttribute,
    cos,
    distance,
    getInstanceData,
    hash11,
    mix,
    mul,
    outputFragColor,
    outputVertexPosition,
    pbr,
    pow,
    reflection,
    remap,
    rotateAround,
    sampleGradient,
    sin,
    smoothstep,
    splitMatrix,
    splitVec,
    sub,
    swizzle,
    textureSample,
    transformDirection,
    transformPosition,
    uniformCameraPosition,
    uniformElapsedSeconds,
    uniformTexture2d,
    uniformView,
    uniformViewProjection,
    uniformWorld,
    vec3,
} from "babylonjs-shading-language";

export class GrassMaterial {
    private readonly material: NodeMaterial;

    constructor(noise: Texture, scene: Scene, options?: Partial<{ fadeDistance: number }>) {
        this.material = new NodeMaterial("GrassMaterial", scene);
        this.material.fillMode = Material.TriangleStripDrawMode;
        this.material.backFaceCulling = false;

        const position = builtinAttribute("position");
        const normal = builtinAttribute("normal");

        const world0 = builtinAttribute("world0");
        const world1 = builtinAttribute("world1");
        const world2 = builtinAttribute("world2");
        const world3 = builtinAttribute("world3");

        const elapsedSeconds = uniformElapsedSeconds();

        const globalWorld = uniformWorld();
        const { instanceID, output: instanceWorld } = getInstanceData(world0, world1, world2, world3, globalWorld);

        const hash = hash11(instanceID);

        const noiseTexture = uniformTexture2d(noise).source;

        const height01 = splitVec(position).y;

        const instancePosition = splitMatrix(instanceWorld).row3;
        const instancePositionXZ = swizzle(instancePosition, "xz");

        const windStrength = textureSample(
            noiseTexture,
            add(mul(0.015, instancePositionXZ), mul(0.05, elapsedSeconds)),
        ).r;
        const windDir = mul(
            2.0 * Math.PI,
            textureSample(noiseTexture, add(mul(0.003, instancePositionXZ), mul(0.003, elapsedSeconds))).r,
        );

        const windCurveAmount = remap(windStrength, [0, 1], [-0.25, 1]);

        const leanAxis = vec3({
            x: cos(windDir),
            y: 0.0,
            z: sin(windDir),
        });

        const maxCurveAngle = 0.6;

        const perBladeCurve = mul(hash, height01);

        const curveAmount = add(mul(perBladeCurve, maxCurveAngle), pow(windCurveAmount, 2));

        const curvedNormal = rotateAround(normal, leanAxis, curveAmount);
        const curvedPosition = rotateAround(position, leanAxis, curveAmount);

        const scalingTextureValue = textureSample(noiseTexture, mul(0.015, instancePositionXZ)).r;
        const scalingFactor = remap(scalingTextureValue, [0, 1], [0.4, 1.0]);

        const cameraPosition = uniformCameraPosition();

        const bladeCameraDistance = distance(splitVec(instancePosition).xyzOut, cameraPosition);
        const fadeDistance = add(options?.fadeDistance ?? 60.0, mul(hash, 10.0));
        const fadeStartDistance = sub(fadeDistance, 10.0);
        const fadeInFactor = sub(1.0, smoothstep(fadeStartDistance, fadeDistance, bladeCameraDistance));

        const finalScalingFactor = mul(scalingFactor, fadeInFactor);

        const scaledCurvedPosition = mul(curvedPosition, finalScalingFactor);

        const positionW = transformPosition(instanceWorld, scaledCurvedPosition);
        const normalW = transformDirection(instanceWorld, curvedNormal);

        const viewProjection = uniformViewProjection();
        const positionClipSpace = transformPosition(viewProjection, positionW);

        const vertexOutput = outputVertexPosition(positionClipSpace);

        const view = uniformView();

        const baseColor = Color3.FromHexString("#1F220C");
        const tipColor = Color3.FromHexString("#234F0E");

        const albedoRgb = sampleGradient(
            [
                [0.1, baseColor],
                [0.35, tipColor],
            ],
            height01,
        );

        const ambientOcclusion = mix(0.7, 1.0, pow(height01, 2.0));

        const pbrShading = pbr(0.0, 0.4, normalW, view, cameraPosition, positionW, {
            reflection: reflection(scaledCurvedPosition, instanceWorld),
            albedoRgb,
            ambientOcclusion,
        });

        const fragOutput = outputFragColor(pbrShading.lighting);

        this.material.addOutputNode(vertexOutput);
        this.material.addOutputNode(fragOutput);
        this.material.build();
    }

    get(): NodeMaterial {
        return this.material;
    }

    dispose(): void {
        this.material.dispose();
    }
}
