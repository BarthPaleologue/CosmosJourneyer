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

import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { assert, describe, expect, it } from "vitest";

import { createSierpinskiMatrices, createSierpinskiTetrahedron } from "./sierpinskiGeometry";

describe("Sierpinski geometry", () => {
    it("has flat outward normals on all four faces", () => {
        const geometry = createSierpinskiTetrahedron(2);
        assert(geometry.positions);
        assert(geometry.normals);
        const positions = Array.from(geometry.positions);
        const normals = Array.from(geometry.normals);
        const center = new Vector3(0, (0.87735 - 0.7 * 3) / 4, 0);
        for (let face = 0; face < 4; face++) {
            const a = Vector3.FromArray(positions, face * 9);
            const b = Vector3.FromArray(positions, face * 9 + 3);
            const c = Vector3.FromArray(positions, face * 9 + 6);
            const normal = Vector3.FromArray(normals, face * 9);
            expect(normal.length()).toBeCloseTo(1);
            expect(Vector3.Dot(normal, b.subtract(a))).toBeCloseTo(0);
            expect(Vector3.Dot(normal, c.subtract(a))).toBeCloseTo(0);
            expect(Vector3.Dot(normal, a.subtract(center))).toBeGreaterThan(0);
        }
    });

    it("retains the four outer vertices through subdivision without exceeding the original bounds", () => {
        const geometry = createSierpinskiTetrahedron(200);
        const positions = geometry.positions;
        assert(positions);
        const vertices = Array.from({ length: 12 }, (_, i) => Vector3.FromArray(positions, i * 3));
        const matrices = createSierpinskiMatrices(3, 200);
        const points: Array<Vector3> = [];
        for (let offset = 0; offset < matrices.length; offset += 16) {
            const matrix = Matrix.FromArray(matrices, offset);
            expect(matrix.determinant()).toBeCloseTo((1 / 8) ** 3);
            for (const vertex of vertices) {
                const point = Vector3.TransformCoordinates(vertex, matrix);
                points.push(point);
                expect(point.length()).toBeLessThan(200);
            }
        }
        expect(matrices.length / 16).toBe(64);
        for (const vertex of vertices) {
            expect(points.some((point) => Vector3.Distance(point, vertex) < 0.0001)).toBe(true);
        }
    });

    it("keeps an unsubdivided tetrahedron unchanged", () => {
        expect(Array.from(createSierpinskiMatrices(0, 200))).toEqual(Array.from(Matrix.Identity().asArray()));
    });
});
