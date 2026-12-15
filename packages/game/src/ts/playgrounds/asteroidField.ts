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

import {
    DirectionalLight,
    HemisphericLight,
    MeshBuilder,
    PhysicsAggregate,
    PhysicsShapeType,
    Scene,
    Vector3,
} from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core";
import { meters } from "@cosmos-journeyer/physics";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadAsteroids } from "@/frontend/assets/objects/asteroids";
import { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { lookAt } from "@/frontend/helpers/transform";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";

import { AsteroidField } from "@/modules/asteroidFields/asteroidField";
import { AsteroidPatch } from "@/modules/asteroidFields/asteroidPatch";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for testing asteroid-field rendering and collisions.
 */
export async function createAsteroidFieldScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const defaultControls = new DefaultControls(scene);

    const camera = defaultControls.getActiveCamera();
    camera.attachControl();

    const asteroids = await loadAsteroids(scene, progressMonitor);

    const directionalLight = new DirectionalLight("sun", new Vector3(1, -1, 0), scene);
    directionalLight.intensity = 0.7;

    const hemi = new HemisphericLight("hemi", Vector3.Up(), scene);
    hemi.intensity = 0.4;

    const scalingFactor = 500;

    defaultControls.getTransform().position.z = -150 * scalingFactor;
    defaultControls.getTransform().position.y = 3 * scalingFactor;
    defaultControls.speed *= scalingFactor;
    camera.maxZ *= scalingFactor;

    const sphere = MeshBuilder.CreateSphere("sphere", { diameter: 20 * scalingFactor }, scene);

    new PhysicsAggregate(sphere, PhysicsShapeType.SPHERE, { mass: 0 }, scene);

    const beltRadius = 170 * scalingFactor;
    const beltSpread = 100 * scalingFactor;

    AsteroidPatch.BATCH_SIZE = 10_000;

    const belt = new AsteroidField(
        42,
        meters(beltRadius - beltSpread / 2),
        meters(beltRadius + beltRadius / 2),
        scene,
        asteroids,
        "asteroidField_playground",
    );

    const torus = MeshBuilder.CreateTorus(
        "torus",
        { diameter: 2 * beltRadius, thickness: 2 * beltSpread, tessellation: 32 },
        scene,
    );
    torus.visibility = 0.1;
    torus.parent = sphere;
    torus.scaling.y = 0.1 / scalingFactor;

    lookAt(defaultControls.getTransform(), sphere.position, scene.useRightHandedSystem);

    scene.onBeforeRenderObservable.add(() => {
        defaultControls.update(getDeltaSeconds(engine));
        belt.update(defaultControls.getTransform().getAbsolutePosition(), getDeltaSeconds(engine));
    });

    attachImageProcessingPipeline(scene, [camera]);

    return scene;
}
