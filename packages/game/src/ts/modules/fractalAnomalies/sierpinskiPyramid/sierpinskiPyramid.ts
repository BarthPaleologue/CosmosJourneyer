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

import "@babylonjs/core/Meshes/thinInstanceMesh";

import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Meters } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import { createSierpinskiMatrices, createSierpinskiTetrahedron } from "./sierpinskiGeometry";
import type { SierpinskiPyramidContentModel } from "./sierpinskiPyramidModel";

export class SierpinskiPyramid {
    private readonly mesh: Mesh;
    private readonly material: PBRMaterial;
    private readonly radius: Meters;

    constructor(model: DeepReadonly<SierpinskiPyramidContentModel>, scene: Scene) {
        this.radius = model.radius;
        this.mesh = new Mesh(model.type, scene);
        this.mesh.receiveShadows = true;
        createSierpinskiTetrahedron(model.radius).applyToMesh(this.mesh);
        this.mesh.thinInstanceSetBuffer("matrix", createSierpinskiMatrices(8, model.radius), 16, true);

        this.material = new PBRMaterial("SierpinskiPyramid", scene);
        this.material.albedoColor = new Color3(model.accentColor.r, model.accentColor.g, model.accentColor.b);
        this.material.metallic = 0.2;
        this.material.roughness = 0.4;
        this.mesh.material = this.material;
    }

    getTransform(): Mesh {
        return this.mesh;
    }

    getBoundingRadius(): Meters {
        return this.radius;
    }

    dispose(): void {
        this.mesh.dispose();
        this.material.dispose();
    }
}
