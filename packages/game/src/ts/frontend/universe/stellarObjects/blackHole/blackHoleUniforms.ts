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

import type { Effect } from "@babylonjs/core/Materials/effect";
import type { CubeTexture } from "@babylonjs/core/Materials/Textures/cubeTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { G, getKerrMetricA, getSchwarzschildRadius, seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { BlackHoleModel } from "@cosmos-journeyer/universe-model";

import { computeSpinAxisOrientation } from "@/frontend/helpers/orbit";

export const BlackHoleUniformNames = {
    STARFIELD_ROTATION: "starfieldRotation",
    ELAPSED_SECONDS: "elapsedSeconds",
    SCHWARZSCHILD_RADIUS: "schwarzschildRadius",
    FRAME_DRAGGING_FACTOR: "frameDraggingFactor",
    ACCRETION_DISK_RADIUS: "accretionDiskRadius",
    INNER_DISK_COLOR: "innerDiskColor",
    OUTER_DISK_COLOR: "outerDiskColor",
    WARPING_MINKOWSKI_FACTOR: "warpingMinkowskiFactor",
    STANDARD_GRAVITATIONAL_PARAMETER: "standardGravitationalParameter",
    WORLD_POSITION: "worldPosition",
    DISK_ROTATION: "diskRotation",
    INVERSE_DISK_ROTATION: "inverseDiskRotation",
};

export const BlackHoleSamplerNames = {
    BACKGROUND_LINEAR: "backgroundLinear",
};

export class BlackHoleUniforms {
    readonly accretionDiskRadius: number;
    readonly innerDiskColor: Color3;
    readonly outerDiskColor: Color3;
    readonly warpingMinkowskiFactor: number;
    readonly schwarzschildRadius: number;
    readonly frameDraggingFactor: number;
    readonly standardGravitationalParameter: number;
    elapsedSeconds: Seconds = seconds(0);
    readonly backgroundLinear: CubeTexture;

    private readonly worldPosition = new Vector3();
    private readonly diskRotation = new Matrix();
    private readonly inverseDiskRotation = new Matrix();

    constructor(blackHoleModel: DeepReadonly<BlackHoleModel>, backgroundLinear: CubeTexture) {
        this.accretionDiskRadius = blackHoleModel.accretionDiskRadius;
        this.warpingMinkowskiFactor = 2.0;
        this.schwarzschildRadius = getSchwarzschildRadius(blackHoleModel.mass);
        const kerrMetricA = getKerrMetricA(blackHoleModel.mass, blackHoleModel.spin.siderealPeriod);
        this.frameDraggingFactor = kerrMetricA / blackHoleModel.mass;
        this.standardGravitationalParameter = G * blackHoleModel.mass;
        this.backgroundLinear = backgroundLinear;
        this.innerDiskColor = new Color3(2.0, 1.2, 0.6);
        this.outerDiskColor = this.innerDiskColor.scale(0.7);

        computeSpinAxisOrientation(blackHoleModel.orbit.plane, blackHoleModel.spin).toRotationMatrix(this.diskRotation);
        this.diskRotation.transposeToRef(this.inverseDiskRotation);
    }

    public setUniforms(effect: Effect, blackHoleTransform: TransformNode, floatingOriginOffset: Vector3): void {
        effect.setMatrix(BlackHoleUniformNames.STARFIELD_ROTATION, this.backgroundLinear.getReflectionTextureMatrix());
        effect.setFloat(BlackHoleUniformNames.ELAPSED_SECONDS, this.elapsedSeconds);
        effect.setFloat(BlackHoleUniformNames.SCHWARZSCHILD_RADIUS, this.schwarzschildRadius);
        effect.setFloat(BlackHoleUniformNames.FRAME_DRAGGING_FACTOR, this.frameDraggingFactor);
        effect.setFloat(BlackHoleUniformNames.ACCRETION_DISK_RADIUS, this.accretionDiskRadius);
        effect.setColor3(BlackHoleUniformNames.INNER_DISK_COLOR, this.innerDiskColor.toLinearSpace());
        effect.setColor3(BlackHoleUniformNames.OUTER_DISK_COLOR, this.outerDiskColor.toLinearSpace());
        effect.setFloat(BlackHoleUniformNames.WARPING_MINKOWSKI_FACTOR, this.warpingMinkowskiFactor);
        effect.setFloat(BlackHoleUniformNames.STANDARD_GRAVITATIONAL_PARAMETER, this.standardGravitationalParameter);

        blackHoleTransform.getAbsolutePosition().subtractToRef(floatingOriginOffset, this.worldPosition);

        effect.setVector3(BlackHoleUniformNames.WORLD_POSITION, this.worldPosition);
        effect.setMatrix(BlackHoleUniformNames.DISK_ROTATION, this.diskRotation);
        effect.setMatrix(BlackHoleUniformNames.INVERSE_DISK_ROTATION, this.inverseDiskRotation);
    }

    public setSamplers(effect: Effect): void {
        effect.setTexture(BlackHoleSamplerNames.BACKGROUND_LINEAR, this.backgroundLinear);
    }
}
