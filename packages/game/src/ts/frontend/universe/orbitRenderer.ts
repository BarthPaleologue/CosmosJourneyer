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

import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math";
import type { Matrix } from "@babylonjs/core/Maths/math";
import type { Mesh } from "@babylonjs/core/Meshes";
import type { Scene } from "@babylonjs/core/scene";
import { getOrbitalPeriod, kilograms, seconds } from "@cosmos-journeyer/physics";

import { getPointOnOrbitLocal } from "@/frontend/helpers/orbit";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";

import type { KeplerianObject } from "./keplerianOrbitalSimulation";
import type { CreateLinesMeshFunction } from "./lineRendering";

export class OrbitRenderer {
    private readonly orbitMeshes = new Map<KeplerianObject, Mesh>();

    private readonly orbitalObjectToParents = new Map<KeplerianObject, ReadonlyArray<KeplerianObject>>();

    private _isVisible = false;

    private readonly createOrbitMeshFromPoints: CreateLinesMeshFunction;

    constructor(createOrbitMeshFromPoints: CreateLinesMeshFunction) {
        this.createOrbitMeshFromPoints = createOrbitMeshFromPoints;
    }

    setOrbitalObjects(orbitalObjects: ReadonlyArray<KeplerianObject>, scene: Scene): void {
        this.reset();

        for (const orbitalObject of orbitalObjects) {
            const parents = orbitalObjects.filter((parent) => orbitalObject.orbit.parentIds.includes(parent.id));

            this.createOrbitMesh(orbitalObject, parents, scene);

            this.orbitalObjectToParents.set(orbitalObject, parents);
        }

        this.setVisibility(this.isVisible());
    }

    private createOrbitMesh(
        orbitalObject: KeplerianObject,
        parents: ReadonlyArray<KeplerianObject>,
        scene: Scene,
    ): void {
        const parentMassSum = kilograms(parents.reduce((sum, parent) => sum + parent.mass, 0));

        const orbit = orbitalObject.orbit;
        const nbSteps = Math.max(100, Math.round(Math.sqrt(orbit.semiMajorAxis / 200e3)));
        const timestep = seconds(getOrbitalPeriod(orbit.semiMajorAxis, parentMassSum) / nbSteps);
        const points: Array<Vector3> = [];

        for (let step = 0; step < nbSteps; step++) {
            const time = seconds(step * timestep);
            points.push(getPointOnOrbitLocal(orbit, parentMassSum, time));
        }

        // wrap around
        if (points[0] !== undefined) {
            points.push(points[0]);
        }

        const orbitMesh = this.createOrbitMeshFromPoints(
            `${orbitalObject.id}OrbitHelper`,
            points,
            { r: 0.4, g: 0.4, b: 0.4 },
            scene,
        );
        orbitMesh.ignoreCameraMaxZ = true;
        orbitMesh.alwaysSelectAsActiveMesh = true;
        this.orbitMeshes.set(orbitalObject, orbitMesh);
    }

    getOrbitMesh(orbitalObject: KeplerianObject): Mesh | undefined {
        return this.orbitMeshes.get(orbitalObject);
    }

    setVisibility(visible: boolean): void {
        this._isVisible = visible;
        for (const orbitMesh of this.orbitMeshes.values()) {
            orbitMesh.setEnabled(visible);
        }
    }

    isVisible(): boolean {
        return this._isVisible;
    }

    update(referencePlaneRotation: Matrix): void {
        if (!this._isVisible) {
            return;
        }
        for (const [orbitalObject, parents] of this.orbitalObjectToParents) {
            const orbitMesh = this.orbitMeshes.get(orbitalObject);
            if (orbitMesh === undefined) {
                throw new Error("Orbit mesh not found");
            }

            const parentBarycenter = Vector3.Zero();
            const massSum = parents.reduce((sum, parent) => sum + parent.mass, 0.001);
            for (const parent of parents) {
                parentBarycenter.addInPlace(parent.getTransform().position.scale(parent.mass));
            }
            parentBarycenter.scaleInPlace(1 / massSum);

            orbitMesh.position.copyFrom(parentBarycenter);
            Quaternion.FromRotationMatrixToRef(referencePlaneRotation, ensureRotationQuaternion(orbitMesh));
            orbitMesh.computeWorldMatrix(true);
        }
    }

    private reset(): void {
        this.orbitMeshes.forEach((orbitMesh) => {
            orbitMesh.dispose(false, true);
        });
        this.orbitMeshes.clear();
        this.orbitalObjectToParents.clear();
    }
}
