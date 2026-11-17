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

import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";

// Preserve the four fixed points and scale of the original distance estimator.
const VERTICES = [
    [0, 0.3 + 0.57735, 0],
    [0, -0.7, 1.1547],
    [1, -0.7, -0.57735],
    [-1, -0.7, -0.57735],
] as const;

/**
 * Creates a flat-shaded tetrahedron in the anomaly's local coordinate system.
 * @param radius Anomaly bounding radius in metres.
 * @returns Four faces with outward normals.
 */
export function createSierpinskiTetrahedron(radius: number): VertexData {
    const data = new VertexData();
    // Clockwise faces, as expected by Babylon's default mesh side orientation.
    const faces = [
        [0, 2, 1],
        [0, 1, 3],
        [0, 3, 2],
        [1, 2, 3],
    ] as const;
    data.positions = faces.flatMap((face) =>
        face.flatMap((index) => VERTICES[index].map((value) => (value * radius) / 2)),
    );
    data.indices = Array.from({ length: 12 }, (_, index) => index);
    data.normals = [];
    VertexData.ComputeNormals(data.positions, data.indices, data.normals);
    return data;
}

/**
 * Creates static thin-instance transforms by repeatedly retaining the four corner tetrahedra.
 * @param subdivisions Nonnegative subdivision count; the instance count is 4 ** subdivisions.
 * @param radius Anomaly bounding radius in metres.
 * @returns Column-major transforms, sixteen floats per tetrahedron.
 */
export function createSierpinskiMatrices(subdivisions: number, radius: number): Float32Array {
    const matrices = new Float32Array(4 ** subdivisions * 16);
    let offset = 0;
    /**
     * Appends leaf transforms without allocating intermediate matrices.
     * @param remaining Subdivisions remaining.
     * @param scale Current tetrahedron scale.
     * @param x Local translation along X.
     * @param y Local translation along Y.
     * @param z Local translation along Z.
     */
    function visit(remaining: number, scale: number, x: number, y: number, z: number): void {
        if (remaining === 0) {
            matrices[offset] = scale;
            matrices[offset + 5] = scale;
            matrices[offset + 10] = scale;
            matrices[offset + 12] = x;
            matrices[offset + 13] = y;
            matrices[offset + 14] = z;
            matrices[offset + 15] = 1;
            offset += 16;
            return;
        }
        const childScale = scale / 2;
        for (const vertex of VERTICES) {
            visit(
                remaining - 1,
                childScale,
                x + (vertex[0] * childScale * radius) / 2,
                y + (vertex[1] * childScale * radius) / 2,
                z + (vertex[2] * childScale * radius) / 2,
            );
        }
    }
    visit(subdivisions, 1, 0, 0, 0);
    return matrices;
}
