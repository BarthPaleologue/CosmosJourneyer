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

import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { Effect } from "@babylonjs/core/Materials/effect";
import { NodeMaterialBlockConnectionPointTypes as Types } from "@babylonjs/core/Materials/Node/Enums/nodeMaterialBlockConnectionPointTypes";
import { NodeMaterialBlockTargets as Targets } from "@babylonjs/core/Materials/Node/Enums/nodeMaterialBlockTargets";
import type { NodeMaterialDefines, NodeMaterial } from "@babylonjs/core/Materials/Node/nodeMaterial";
import { NodeMaterialBlock } from "@babylonjs/core/Materials/Node/nodeMaterialBlock";
import {
    NodeMaterialConnectionPoint,
    NodeMaterialConnectionPointDirection as Direction,
} from "@babylonjs/core/Materials/Node/nodeMaterialBlockConnectionPoint";
import type { NodeMaterialBuildState } from "@babylonjs/core/Materials/Node/nodeMaterialBuildState";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Meters } from "@cosmos-journeyer/physics";

import { setCameraUniforms } from "@/frontend/postProcesses/uniforms/cameraUniforms";
import { setObjectUniforms } from "@/frontend/postProcesses/uniforms/objectUniforms";
import { setStellarObjectUniforms } from "@/frontend/postProcesses/uniforms/stellarObjectUniforms";

import raySphere from "../../../shaders/utils/rayIntersectSphere.glsl";
import type { FractalShader } from "./fractalShader";
import raymarch from "./shaders/raymarch.glsl";

export type FractalAnimation = { elapsedSeconds: number };

/** Shares a distance-estimator intersection between color and depth graphs. */
// eslint-disable-next-line cosmos/composition-over-inheritance -- Babylon drives custom blocks through NodeMaterialBlock lifecycle and protected build hooks.
export class FractalRaymarchBlock extends NodeMaterialBlock {
    readonly worldPosition = new NodeMaterialConnectionPoint("worldPosition", this, Direction.Input);
    readonly viewProjection = new NodeMaterialConnectionPoint("viewProjection", this, Direction.Input);
    readonly color = new NodeMaterialConnectionPoint("color", this, Direction.Output);
    readonly windowDepth = new NodeMaterialConnectionPoint("windowDepth", this, Direction.Output);

    private readonly rotation = new Matrix();
    private readonly radius: Meters;
    private readonly shader: Readonly<FractalShader>;
    private readonly animation: FractalAnimation;

    constructor(radius: Meters, shader: Readonly<FractalShader>, animation: FractalAnimation) {
        super("Fractal intersection", Targets.Fragment);
        this.radius = radius;
        this.shader = shader;
        this.animation = animation;
        this.registerInput("worldPosition", Types.Vector4, false, Targets.Fragment, this.worldPosition);
        this.registerInput("viewProjection", Types.Matrix, false, Targets.Fragment, this.viewProjection);
        this.registerOutput("color", Types.Color3, Targets.Fragment, this.color);
        this.registerOutput("windowDepth", Types.Float, Targets.Fragment, this.windowDepth);
    }

    override getClassName(): string {
        return "FractalRaymarchBlock";
    }

    override prepareDefines(defines: NodeMaterialDefines, material: NodeMaterial): void {
        defines.setValue(
            "FRACTAL_STAR_COUNT",
            Math.max(1, material.getScene().lights.filter((light) => light instanceof DirectionalLight).length),
            true,
        );
        defines.setValue("IS_NDC_HALF_ZRANGE", material.getScene().getEngine().isNDCHalfZRange, true);
    }

    // eslint-disable-next-line cosmos/explicit-function-contracts -- Babylon also calls bind without a mesh; the override must preserve that lifecycle contract.
    override bind(effect: Effect, material: NodeMaterial, mesh: Mesh | undefined): void {
        const scene = material.getScene();
        const camera = scene.activeCamera;
        if (mesh === undefined || camera === null) {
            return;
        }
        setCameraUniforms(effect, camera, scene.floatingOriginMode);
        setObjectUniforms(effect, mesh, this.radius, scene.floatingOriginOffset);
        mesh.getWorldMatrix().getRotationMatrixToRef(this.rotation);
        effect.setMatrix("fractal_rotation", this.rotation);
        setStellarObjectUniforms(
            effect,
            scene.lights.filter((light) => light instanceof DirectionalLight),
        );
        effect.setFloat("elapsedSeconds", this.animation.elapsedSeconds);
        effect.setFloat(
            "average_screen_size",
            (scene.getEngine().getRenderWidth() + scene.getEngine().getRenderHeight()) / 2,
        );
        effect.setColor3("accent_color", this.shader.color);
        this.shader.parameters?.bind(effect);
        effect.setFloat("fractal_far", camera.maxZ);
    }

    protected override _buildBlock(state: NodeMaterialBuildState): void {
        super._buildBlock(state);
        state.sharedData.bindableBlocks.push(this);
        state.sharedData.blocksWithDefines.push(this);
        state.uniforms.push(
            "camera_position",
            "object_position",
            "object_radius",
            "object_scaling_determinant",
            "elapsedSeconds",
            "average_screen_size",
            "accent_color",
            "fractal_far",
            "fractal_rotation",
            "nbStars",
            "star_directions",
            "star_colors",
            ...(this.shader.parameters?.uniforms ?? []),
        );
        state._emitFunction(
            "fractalRaymarch",
            `
#define RAYMARCHED_BODY_MARCHING_ITERATIONS 64
uniform vec3 camera_position;
uniform vec3 object_position;
uniform float object_radius;
uniform float object_scaling_determinant;
uniform float elapsedSeconds;
uniform float fractal_far;
uniform mat4 fractal_rotation;
uniform int nbStars;
uniform vec3 star_directions[FRACTAL_STAR_COUNT];
uniform vec3 star_colors[FRACTAL_STAR_COUNT];
${raySphere}
${this.shader.source}
${raymarch}
`,
            "",
        );
        const direction = state._getFreeVariableName("fractalViewDirection");
        const distance = state._getFreeVariableName("fractalDistance");
        const clip = state._getFreeVariableName("fractalClip");
        state.compilationString += `
vec3 ${direction} = normalize(${this.worldPosition.associatedVariableName}.xyz - camera_position);
float ${distance};
${state._declareOutput(this.color)};
if (!sampleRaymarchedBody(${direction}, fractal_far, ${distance}, ${this.color.associatedVariableName})) {
    discard;
}
vec4 ${clip} = ${this.viewProjection.associatedVariableName} * vec4(camera_position + ${direction} * ${distance}, 1.0);
${state._declareOutput(this.windowDepth)} = ${clip}.z / ${clip}.w;
#ifndef IS_NDC_HALF_ZRANGE
${this.windowDepth.associatedVariableName} = ${this.windowDepth.associatedVariableName} * 0.5 + 0.5;
#endif
`;
    }
}
