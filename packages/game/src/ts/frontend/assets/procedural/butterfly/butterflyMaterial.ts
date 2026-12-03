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
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import {
    abs,
    add,
    builtinAttribute,
    cos,
    discardTest,
    div,
    fract,
    getInstanceData,
    hash11,
    hslToRgb,
    mul,
    outputFragColor,
    outputVertexPosition,
    pbr,
    reflection,
    remap,
    rgbToHsl,
    rotateAround,
    sign,
    sin,
    splitVec,
    sub,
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

export class ButterflyMaterial {
    private readonly material: NodeMaterial;

    constructor(butterflyTexture: Texture, scene: Scene) {
        this.material = new NodeMaterial("ButterflyMaterial", scene);
        this.material.fillMode = Material.TriangleStripDrawMode;
        this.material.backFaceCulling = false;

        const position = builtinAttribute("position");
        const normal = builtinAttribute("normal");
        const uv = builtinAttribute("uv");

        const world0 = builtinAttribute("world0");
        const world1 = builtinAttribute("world1");
        const world2 = builtinAttribute("world2");
        const world3 = builtinAttribute("world3");

        const elapsedSeconds = uniformElapsedSeconds();

        const globalWorld = uniformWorld();
        const { instanceID, output: instanceWorld } = getInstanceData(world0, world1, world2, world3, globalWorld);

        const hash = hash11(instanceID);

        const scaling = remap(hash, [0, 1], [0.02, 0.1]);

        const scaledPosition = mul(position, scaling);

        const flappingPeriod = remap(hash, [0, 1], [0.25, 0.75]);
        const flappingOmega = div(2 * Math.PI, flappingPeriod);
        const phase = mul(hash, 2 * Math.PI);
        const wingFlapJitter = sin(add(mul(flappingOmega, elapsedSeconds), phase));

        const movementY = add(sin(add(mul(0.2, elapsedSeconds), phase)), 3);

        const wingAngleShape = abs(cos(add(mul(flappingOmega, elapsedSeconds), phase)));
        const wingAngle = remap(sub(1, wingAngleShape), [0, 1], [-0.7, 1]);

        const splitPosition = splitVec(position);
        const butterflyForward = new Vector3(1, 0, 0);

        const signedWingAngle = mul(sign(splitPosition.z), wingAngle);
        const flappingPosition = rotateAround(scaledPosition, butterflyForward, signedWingAngle);

        const flappingNormal = rotateAround(normal, butterflyForward, signedWingAngle);

        const totalMovementY = add(mul(0.3, movementY), mul(mul(scaling, 0.2), wingFlapJitter));

        const splitFlappingPosition = splitVec(flappingPosition);

        const position2 = vec3({
            x: splitFlappingPosition.x,
            y: add(splitFlappingPosition.y, totalMovementY),
            z: splitFlappingPosition.z,
        });
        const rotationAngle = cos(elapsedSeconds);

        const position3 = rotateAround(position2, Vector3.Up(), rotationAngle);

        const finalNormal = rotateAround(flappingNormal, Vector3.Up(), rotationAngle);

        const positionW = transformPosition(instanceWorld, position3);
        const normalW = transformDirection(instanceWorld, finalNormal);

        const viewProjection = uniformViewProjection();
        const positionClipSpace = transformPosition(viewProjection, positionW);

        const vertexOutput = outputVertexPosition(positionClipSpace);

        const albedoTexture = uniformTexture2d(butterflyTexture).source;
        const albedo = textureSample(albedoTexture, uv);

        discardTest(albedo.a, 0.1);

        const albedoHsl = rgbToHsl(albedo.rgb);
        const splitAlbedoHsl = splitVec(albedoHsl);
        const hueShift = hash;
        const shiftedHue = fract(add(splitAlbedoHsl.x, hueShift));
        const shiftedAlbedoHsl = vec3({ x: shiftedHue, y: splitAlbedoHsl.y, z: splitAlbedoHsl.z });
        const shiftedAlbedo = hslToRgb(shiftedAlbedoHsl);

        const view = uniformView();
        const cameraPosition = uniformCameraPosition();
        const shading = pbr(0, 1, normalW, view, cameraPosition, positionW, {
            albedoRgb: shiftedAlbedo,
            reflection: reflection(position3, instanceWorld),
        });

        const ambient = mul(0.8, shiftedAlbedo);

        const fragOutput = outputFragColor(add(ambient, shading.lighting), { alpha: albedo.a });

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
