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

import { Axis, Space } from "@babylonjs/core/Maths/math.axis";
import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Radians } from "@cosmos-journeyer/physics";

/**
 * Orients a transform toward a world-space target with the scene’s handedness correction.
 * @param transformNode - Transform whose pose is read or updated.
 * @param target - World-space point to face.
 * @param useRightHandedSystem - Whether the scene uses right-handed coordinates.
 */
export function lookAt(transformNode: TransformNode, target: Vector3, useRightHandedSystem: boolean): void {
    transformNode.lookAt(target);
    if (useRightHandedSystem) {
        transformNode.rotate(Axis.Y, Math.PI);
    }
}

/**
 * Applies a world-space displacement and refreshes the transform matrix.
 * @param transformNode - Transform whose pose is read or updated.
 * @param displacement - World-space translation.
 */
export function translate(transformNode: TransformNode, displacement: Vector3): void {
    transformNode.setAbsolutePosition(transformNode.getAbsolutePosition().add(displacement));
    transformNode.computeWorldMatrix(true);
}

/**
 * Refreshes the world matrix after rotation around a pivot.
 * @param transformNode - Transform whose pose is read or updated.
 * @param pivot - World-space rotation center.
 * @param axis - World-space rotation axis.
 * @param amount - Rotation angle in radians.
 */
export function rotateAround(transformNode: TransformNode, pivot: Vector3, axis: Vector3, amount: Radians): void {
    transformNode.rotateAround(pivot, axis, amount);
    transformNode.computeWorldMatrix(true);
}

/**
 * @param transformNode - Transform whose pose is read or updated.
 * @param axis - World-space rotation axis.
 * @param amount - Rotation angle in radians.
 */
export function rotate(transformNode: TransformNode, axis: Vector3, amount: Radians): void {
    transformNode.rotate(axis, amount, Space.WORLD);
}

/**
 * Returns the node's quaternion, initializing it to the identity when absent.
 * @param transformNode - Transform whose quaternion is needed.
 * @returns The quaternion owned by the transform.
 */
export function ensureRotationQuaternion(transformNode: TransformNode): Quaternion {
    transformNode.rotationQuaternion ??= Quaternion.Identity();
    return transformNode.rotationQuaternion;
}

/**
 * Returns the transform's quaternion, initializing it from its Euler rotation when absent.
 * @param transformNode - Transform whose pose is read or updated.
 * @returns The quaternion stored on the transform.
 */
export function getRotationQuaternion(transformNode: TransformNode): Quaternion {
    if (transformNode.rotationQuaternion !== null) {
        return transformNode.rotationQuaternion;
    }

    // Babylon clears the Euler rotation when setting the quaternion.
    const { x, y, z } = transformNode.rotation;
    const rotation = ensureRotationQuaternion(transformNode);
    return Quaternion.FromEulerAnglesToRef(x, y, z, rotation);
}

/**
 * Copies a rotation into the transform's quaternion and refreshes the world matrix.
 * @param transformNode - Transform whose pose is read or updated.
 * @param newRotation - Rotation quaternion to copy.
 */
export function setRotationQuaternion(transformNode: TransformNode, newRotation: Quaternion): void {
    ensureRotationQuaternion(transformNode).copyFrom(newRotation);
    transformNode.computeWorldMatrix(true);
}

/**
 * Resets the node's quaternion to the identity and refreshes its world matrix.
 * @param transformNode - Transform whose rotation is reset.
 */
export function resetRotationQuaternion(transformNode: TransformNode): void {
    const rotation = transformNode.rotationQuaternion;
    if (rotation === null) {
        ensureRotationQuaternion(transformNode);
    } else {
        rotation.set(0, 0, 0, 1);
    }

    transformNode.computeWorldMatrix(true);
}

/* #region directions */

/**
 * @param transformNode - Transform whose pose is read or updated.
 * @param amount - Rotation angle in radians.
 */
export function roll(transformNode: TransformNode, amount: Radians): void {
    rotate(transformNode, transformNode.forward, amount);
}

/**
 * @param transformNode - Transform whose pose is read or updated.
 * @param amount - Rotation angle in radians.
 */
export function pitch(transformNode: TransformNode, amount: Radians): void {
    rotate(transformNode, transformNode.right, amount);
}

/**
 * @param transformNode - Transform whose pose is read or updated.
 * @param amount - Rotation angle in radians.
 */
export function yaw(transformNode: TransformNode, amount: Radians): void {
    rotate(transformNode, transformNode.up, amount);
}

/* #endregion directions */
