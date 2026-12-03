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

import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import { expect, it } from "vitest";

import { SierpinskiPyramid } from "./sierpinskiPyramid";

it("renders eight subdivisions from one tetrahedron and disposes only its own resources", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        const otherMesh = new Mesh("other", scene);
        const anomaly = new SierpinskiPyramid(
            {
                type: "sierpinskiPyramid",
                radius: meters(200e3),
                accentColor: { r: 0.2, g: 0.8, b: 0.4 },
            },
            scene,
        );
        const mesh = anomaly.getTransform();
        expect(mesh.getTotalVertices()).toBe(12);
        expect(mesh.thinInstanceCount).toBe(65_536);
        mesh.scalingDeterminant = 1 / 100e3;
        mesh.position.set(5, 10, 15);
        mesh.rotation.set(0.2, 0.3, 0.4);
        mesh.computeWorldMatrix(true);
        const bounds = mesh.getBoundingInfo().boundingSphere;
        expect(bounds.radiusWorld).toBeGreaterThan(1);
        expect(bounds.radiusWorld).toBeLessThan(3);
        expect(anomaly.getBoundingRadius()).toBe(200e3);
        const materialCount = scene.materials.length;
        anomaly.dispose();
        expect(mesh.isDisposed()).toBe(true);
        expect(scene.meshes).toEqual([otherMesh]);
        expect(scene.materials).toHaveLength(materialCount - 1);
    } finally {
        scene.dispose();
        engine.dispose();
    }
});
