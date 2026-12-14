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

import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import {
    abs,
    add,
    builtinAttribute,
    color,
    createBslMaterial,
    distance,
    floor,
    fract,
    max,
    mix,
    mod,
    mul,
    oneMinus,
    outputFragColor,
    outputVertexPosition,
    pbr,
    smoothstep,
    splitVec,
    step,
    swizzle,
    transformDirection,
    transformPosition,
    uniformCameraPosition,
    uniformView,
    uniformViewProjection,
    uniformWorld,
    vec,
    vec2,
} from "babylonjs-shading-language";

export function createCheckerboardMaterial(scene: Scene) {
    const position = builtinAttribute("position");
    const normal = builtinAttribute("normal");

    const world = uniformWorld();
    const positionWorld = transformPosition(world, position);
    const normalWorld = transformDirection(world, normal);

    const viewProjection = uniformViewProjection();
    const positionClip = transformPosition(viewProjection, positionWorld);

    const color1 = color(Color3.FromHexString("#777777"));
    const color2 = color(Color3.FromHexString("#000000"));

    const cell2d = swizzle(position, "xz");

    const checker = splitVec(fract(cell2d));

    //const decision = abs(mod(add(checker.x, checker.y), 2));

    const gridY = mul(step(0.48, checker.y), oneMinus(step(0.52, checker.y)));

    const gridX = mul(step(0.48, checker.x), oneMinus(step(0.52, checker.x)));

    const cameraPosition = uniformCameraPosition();
    const cameraDistance = distance(swizzle(positionWorld, "xyz"), cameraPosition);

    const fadeOut = oneMinus(smoothstep(20, 30, cameraDistance));

    const decision = mul(max(gridY, gridX), fadeOut);

    const checkerboardPattern = mix(color1, color2, decision);

    const view = uniformView();
    const finalColor = pbr(0, 0.7, normalWorld, view, cameraPosition, positionWorld, {
        albedoRgb: checkerboardPattern,
    }).lighting;

    return createBslMaterial("checkerboard", scene, {
        vertex: outputVertexPosition(positionClip),
        fragment: outputFragColor(finalColor),
    });
}
