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

import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Quaternion } from "@babylonjs/core/Maths/math.vector";
import { kilograms, seconds } from "@cosmos-journeyer/physics";
import type { Kilograms, Seconds } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { Orbit, SpinModel } from "@cosmos-journeyer/universe-model";

import { computeAbsoluteOrientation, getPointOnOrbitLocal } from "@/frontend/helpers/orbit";

import type { Transformable } from "./architecture/transformable";

export type OrbitalTransform = {
    readonly position: Vector3;
    readonly orientation: Quaternion;
};

export type RelativeTransformFrame = "reference" | "inertial";

export type KeplerianObject = Transformable &
    Readonly<{
        readonly id: string;
        readonly mass: Kilograms;
        readonly orbit: DeepReadonly<Orbit>;
        readonly spin: DeepReadonly<SpinModel>;
    }>;

/**
 * Responsible for computing orbital positions and orientations of objects based on Kepler's laws of planetary motion.
 */
export class KeplerianOrbitalSimulation {
    private readonly objectsById = new Map<string, KeplerianObject>();
    private readonly objectToParents = new Map<KeplerianObject, ReadonlyArray<KeplerianObject>>();
    private readonly initialPositions = new Map<KeplerianObject, Vector3>();
    private readonly transformCache = new Map<KeplerianObject, OrbitalTransform>();

    private readonly orbitalObjects: Array<KeplerianObject> = [];

    private readonly objectsAwaitingParents = new Set<KeplerianObject>();

    private elapsedSeconds = seconds(0);

    public constructor(orbitalObjects: ReadonlyArray<KeplerianObject>) {
        this.addObjects(orbitalObjects);
    }

    /**
     * Adds orbital models to the simulation in parent-before-child order.
     * @param orbitalObjects - The ordered orbital models to add, with each parent before its children.
     */
    public addObjects(orbitalObjects: ReadonlyArray<KeplerianObject>) {
        for (const object of orbitalObjects) {
            this.addObject(object);
        }

        if (this.objectsAwaitingParents.size > 0) {
            const objectsAwaitingParents = [...this.objectsAwaitingParents];
            this.objectsAwaitingParents.clear();

            for (const object of objectsAwaitingParents) {
                this.addObject(object);
            }
        }
    }

    private addObject(object: KeplerianObject) {
        const orbit = object.orbit;
        const parents = orbit.parentIds
            .map((parentId) => {
                const parent = this.objectsById.get(parentId);
                if (parent === undefined) {
                    this.objectsAwaitingParents.add(object);
                }
                return parent;
            })
            .filter((parent) => parent !== undefined);

        if (this.objectsAwaitingParents.has(object)) {
            return;
        }

        this.objectsById.set(object.id, object);
        this.initialPositions.set(object, object.getTransform().position.clone());
        this.objectToParents.set(object, parents);
        this.orbitalObjects.push(object);
    }

    public getObjects(): Iterable<KeplerianObject> {
        return this.orbitalObjects;
    }

    public update(elapsedSeconds: Seconds): void {
        this.elapsedSeconds = elapsedSeconds;
        this.transformCache.clear();
    }

    public getTransform(objectId: string): OrbitalTransform | undefined {
        const object = this.objectsById.get(objectId);
        if (object === undefined) {
            return undefined;
        }

        return this.getTransformFromObject(object);
    }

    /**
     * Returns an object transform expressed relative to a chosen orbital reference frame.
     * @param objectId The object whose transform is returned.
     * @param referenceObjectId The object used as the local origin.
     * @param frame "reference" expresses the result in the reference object's rotating frame; "inertial" only subtracts the reference position.
     * @returns The transform from the reference object to the requested object in the selected frame.
     */
    public getRelativeTransform(
        objectId: string,
        referenceObjectId: string,
        frame: RelativeTransformFrame,
    ): OrbitalTransform | undefined {
        const transform = this.getTransform(objectId);
        const referenceTransform = this.getTransform(referenceObjectId);

        if (transform === undefined || referenceTransform === undefined) {
            return undefined;
        }

        if (frame === "inertial") {
            return {
                position: transform.position.subtract(referenceTransform.position),
                orientation: transform.orientation,
            };
        }

        const inverseReferenceOrientation = referenceTransform.orientation.conjugate();
        const relativePosition = transform.position
            .subtract(referenceTransform.position)
            .applyRotationQuaternion(inverseReferenceOrientation);
        const relativeOrientation = inverseReferenceOrientation.multiply(transform.orientation);

        return {
            position: relativePosition,
            orientation: relativeOrientation,
        };
    }

    private getTransformFromObject(object: KeplerianObject): OrbitalTransform {
        const cachedTransform = this.transformCache.get(object);
        if (cachedTransform !== undefined) {
            return cachedTransform;
        }

        const transform = {
            position: this.computeAbsolutePosition(object),
            orientation: this.computeAbsoluteOrientation(object),
        };
        this.transformCache.set(object, transform);

        return transform;
    }

    private computeAbsolutePosition(object: KeplerianObject): Vector3 {
        const parents = this.objectToParents.get(object);
        if (parents === undefined) {
            return object.getTransform().position.clone();
        }

        const orbit = object.orbit;
        if (orbit.semiMajorAxis === 0 || parents.length === 0) {
            const initialPosition = this.initialPositions.get(object);
            if (initialPosition === undefined) {
                return object.getTransform().position.clone();
            }
            return initialPosition.clone();
        }

        const barycenter = Vector3.Zero();
        let sumOfMasses = kilograms(0);
        for (const parent of parents) {
            const parentTransform = this.getTransformFromObject(parent);
            const parentMass = parent.mass;
            barycenter.addInPlace(parentTransform.position.scale(parentMass));
            sumOfMasses = kilograms(sumOfMasses + parentMass);
        }
        if (sumOfMasses === 0) {
            const initialPosition = this.initialPositions.get(object);
            return initialPosition?.clone() ?? object.getTransform().position.clone();
        }
        barycenter.scaleInPlace(1 / sumOfMasses);

        return getPointOnOrbitLocal(orbit, sumOfMasses, this.elapsedSeconds).addInPlace(barycenter);
    }

    private computeAbsoluteOrientation(object: KeplerianObject): Quaternion {
        return computeAbsoluteOrientation(object.orbit.plane, object.spin, this.elapsedSeconds);
    }
}
