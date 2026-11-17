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

import { FragDepthBlock } from "@babylonjs/core/Materials/Node/Blocks/Fragment/fragDepthBlock";
import { NodeMaterial } from "@babylonjs/core/Materials/Node/nodeMaterial";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Meters } from "@cosmos-journeyer/physics";
import {
    builtinAttribute,
    outputFragColor,
    outputVertexPosition,
    transformPosition,
    uniformViewProjection,
    uniformWorld,
    vec3,
} from "babylonjs-shading-language";

import type { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";

import { FractalRaymarchBlock } from "./fractalRaymarchBlock";
import type { FractalShader } from "./fractalShader";

type FractalGeometry = { type: string; radius: Meters };

export class FractalProxy {
    private readonly mesh: Mesh;
    private readonly colorMaterial: NodeMaterial;
    private readonly depthMaterial: NodeMaterial;
    private readonly animation = { elapsedSeconds: 0 };

    private readonly model: Readonly<FractalGeometry>;

    private readonly shader: Readonly<FractalShader>;

    constructor(
        model: Readonly<FractalGeometry>,
        shader: Readonly<FractalShader>,
        scene: Scene,
        depthRendererManager: DepthRendererManager,
    ) {
        this.shader = shader;
        this.model = { type: model.type, radius: model.radius };
        this.mesh = CreateBox(model.type, { size: model.radius * 2 }, scene);
        this.colorMaterial = this.createMaterial(scene, "color");
        this.depthMaterial = this.createMaterial(scene, "depth");
        this.mesh.material = this.colorMaterial;
        depthRendererManager.setMaterialForRendering(this.mesh, this.depthMaterial);
    }

    private createMaterial(scene: Scene, output: "color" | "depth"): NodeMaterial {
        const material = new NodeMaterial(`${this.model.type}-${output}`, scene);
        material.backFaceCulling = true;
        material.cullBackFaces = false;
        const worldPosition = transformPosition(uniformWorld(), builtinAttribute("position"));
        const projection = uniformViewProjection();
        const raymarch = new FractalRaymarchBlock(this.model.radius, this.shader, this.animation);
        worldPosition.connectTo(raymarch.worldPosition);
        projection.connectTo(raymarch.viewProjection);
        material.addOutputNode(outputVertexPosition(transformPosition(projection, worldPosition)));
        material.addOutputNode(
            outputFragColor(output === "depth" ? vec3({ x: raymarch.windowDepth, y: 0, z: 0 }) : raymarch.color),
        );
        const depth = new FragDepthBlock("Fractal fragment depth");
        raymarch.windowDepth.connectTo(depth.depth);
        material.addOutputNode(depth);
        material.build();
        return material;
    }

    getTransform(): Mesh {
        return this.mesh;
    }

    getBoundingRadius(): Meters {
        return this.model.radius;
    }

    update(deltaSeconds: number): void {
        this.animation.elapsedSeconds = (this.animation.elapsedSeconds + deltaSeconds) % (24 * 60 * 60);
    }

    dispose(): void {
        this.mesh.dispose();
        this.colorMaterial.dispose();
        this.depthMaterial.dispose();
    }
}
