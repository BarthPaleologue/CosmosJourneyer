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

import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math";
import { TransformNode } from "@babylonjs/core/Meshes";
import { Scene } from "@babylonjs/core/scene";
import { afterAll, describe, expect, it } from "vitest";

import {
    ensureRotationQuaternion,
    getRotationQuaternion,
    resetRotationQuaternion,
    setRotationQuaternion,
} from "./transform";

describe("BasicTransform", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);

    afterAll(() => {
        scene.dispose();
        engine.dispose();
    });

    const transform = new TransformNode("transform", scene);
    it("can rotate around a pivot", () => {
        transform.setAbsolutePosition(new Vector3(1, 0, 0));
        transform.rotateAround(new Vector3(0, 0, 0), new Vector3(0, 1, 0), Math.PI / 2);
        expect(transform.getAbsolutePosition().equals(new Vector3(0, 0, -1))).toBe(true);
    });

    it("initializes an unrotated transform with the identity quaternion", () => {
        const node = new TransformNode("unrotated", scene);

        const rotation = getRotationQuaternion(node);

        expect(rotation.equals(Quaternion.Identity())).toBe(true);
        expect(node.rotationQuaternion).toBe(rotation);
        expect(getRotationQuaternion(node)).toBe(rotation);
    });

    it("reuses the initialized quaternion without resetting its value", () => {
        const node = new TransformNode("quaternion initialization", scene);
        const rotation = ensureRotationQuaternion(node);
        expect(rotation.equals(Quaternion.Identity())).toBe(true);

        Quaternion.RotationYawPitchRollToRef(0.4, 0.7, -0.3, rotation);
        const previousRotation = rotation.clone();
        expect(ensureRotationQuaternion(node)).toBe(rotation);
        expect(rotation.equals(previousRotation)).toBe(true);
    });

    it("preserves an Euler orientation when initializing its quaternion", () => {
        const node = new TransformNode("Euler rotation", scene);
        node.rotation.set(0.4, 0.7, -0.3);
        node.computeWorldMatrix(true);
        const previousWorldMatrix = node.getWorldMatrix().clone();

        getRotationQuaternion(node);
        node.computeWorldMatrix(true);

        expect(Array.from(node.getWorldMatrix().m)).toEqual(Array.from(previousWorldMatrix.m));
    });

    it("returns an existing quaternion without replacing it", () => {
        const node = new TransformNode("quaternion rotation", scene);
        const rotation = Quaternion.RotationYawPitchRollToRef(0.4, 0.7, -0.3, ensureRotationQuaternion(node));
        const previousRotation = rotation.clone();

        expect(getRotationQuaternion(node)).toBe(rotation);
        expect(rotation.equals(previousRotation)).toBe(true);
    });
    it("copies the rotation without sharing or replacing the node's quaternion", () => {
        const node = new TransformNode("target", scene);
        const source = new TransformNode("source", scene);
        const sourceRotation = ensureRotationQuaternion(source);
        const nodeRotation = getRotationQuaternion(node);
        const previousMatrix = node.getWorldMatrix().clone();
        Quaternion.RotationYawPitchRollToRef(0.4, 0.7, -0.3, sourceRotation);

        setRotationQuaternion(node, sourceRotation);

        expect(node.rotationQuaternion).toBe(nodeRotation);
        expect(nodeRotation.equals(sourceRotation)).toBe(true);
        expect(node.getWorldMatrix().equals(previousMatrix)).toBe(false);
        sourceRotation.set(0, 0, 0, 1);
        expect(nodeRotation.equals(sourceRotation)).toBe(false);
    });

    it("resets a cached rotation without replacing the node's quaternion", () => {
        const node = new TransformNode("reset rotation", scene);
        const rotation = Quaternion.RotationYawPitchRollToRef(0.4, 0.7, -0.3, ensureRotationQuaternion(node));
        expect(node.getWorldMatrix().isIdentity()).toBe(false);
        node.rotation.x = 0.2;

        resetRotationQuaternion(node);

        expect(node.rotationQuaternion).toBe(rotation);
        expect(node.rotation.x).toBe(0.2);
        expect(node.getWorldMatrix().isIdentity()).toBe(true);
    });

    it("initializes an identity quaternion when resetting an Euler rotation", () => {
        const node = new TransformNode("reset Euler rotation", scene);
        node.rotation.x = 0.2;
        expect(node.getWorldMatrix().isIdentity()).toBe(false);

        resetRotationQuaternion(node);

        expect(node.rotationQuaternion?.equals(Quaternion.Identity())).toBe(true);
        expect(node.rotation.lengthSquared()).toBe(0);
        expect(node.getWorldMatrix().isIdentity()).toBe(true);
    });
});
