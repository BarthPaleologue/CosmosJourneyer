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
    Axis,
    Color3,
    DirectionalLight,
    HemisphericLight,
    MeshBuilder,
    PBRMetallicRoughnessMaterial,
    PhysicsAggregate,
    PhysicsShapeType,
    Space,
} from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { kilograms, meters } from "@cosmos-journeyer/physics";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadHumanoidPrefabs } from "@/frontend/assets/objects/humanoids";
import { CharacterControls } from "@/frontend/controls/characterControls/characterControls";
import { CharacterInputs } from "@/frontend/controls/characterControls/characterControlsInputs";
import { HumanoidAvatar } from "@/frontend/controls/characterControls/humanoidAvatar";
import { DepthRendererManager } from "@/frontend/helpers/depthRendererManager";
import { alignRotationToRef } from "@/frontend/helpers/rotation";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { getRotationQuaternion } from "@/frontend/helpers/transform";
import { GravitySystem } from "@/frontend/universe/gravitySystem";

import { createSky, enablePhysics, enablePointerLock, enableShadows } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for testing character controls in zero gravity.
 */
export async function createCharacterDemoScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;

    const physicsEngine = await enablePhysics(scene, { gravity: Vector3.Zero() });

    enablePointerLock(engine);

    const humanoids = await loadHumanoidPrefabs(scene, progressMonitor);

    const light = new DirectionalLight("dir01", new Vector3(1, -2, -1), scene);
    light.position = new Vector3(5, 5, 5).scaleInPlace(10);

    createSky(light.direction.scale(-1), scene);

    const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.5;

    const groundRadius = meters(40);
    const ground = MeshBuilder.CreateIcoSphere("ground", { radius: groundRadius }, scene);

    new PhysicsAggregate(ground, PhysicsShapeType.MESH, { mass: 0, restitution: 0.2 }, scene);

    const groundMaterial = new PBRMetallicRoughnessMaterial("groundMaterial", scene);
    groundMaterial.baseColor = new Color3(0.5, 0.5, 0.5);
    ground.material = groundMaterial;

    const humanoidInstance = humanoids.astronaut.spawn();
    if (!humanoidInstance.success) {
        throw new Error(`Failed to instantiate character: ${humanoidInstance.error}`);
    }

    const character = new HumanoidAvatar(humanoidInstance.value, physicsEngine, scene);

    const characterControls = new CharacterControls(character, scene);
    characterControls.getTransform().position.y = groundRadius;

    const humanoid2 = humanoids.placeholder.spawn();
    if (!humanoid2.success) {
        throw new Error(`Failed to instantiate character: ${humanoid2.error}`);
    }
    const character2 = new HumanoidAvatar(humanoid2.value, physicsEngine, scene);
    character2.getTransform().position = new Vector3(10, groundRadius, 7.5);
    const dirToCenter = character2.getTransform().position.negate().normalize();
    const rayCastResult2 = physicsEngine.raycast(
        character2.getTransform().position,
        character2.getTransform().position.add(dirToCenter.scale(30)),
    );
    if (rayCastResult2.hasHit) {
        character2.getTransform().position = rayCastResult2.hitPointWorld;
    }

    const humanoid3 = humanoids.placeholder.spawn();
    if (!humanoid3.success) {
        throw new Error(`Failed to instantiate character: ${humanoid3.error}`);
    }
    const character3 = new HumanoidAvatar(humanoid3.value, physicsEngine, scene);
    character3.getTransform().position = new Vector3(10, groundRadius, 6);
    character3.getTransform().rotate(Axis.Y, Math.PI, Space.WORLD);
    const rayCastResult3 = physicsEngine.raycast(
        character3.getTransform().position,
        character3.getTransform().position.add(dirToCenter.scale(30)),
    );
    if (rayCastResult3.hasHit) {
        character3.getTransform().position = rayCastResult3.hitPointWorld;
    }

    enableShadows(light, new DepthRendererManager(scene));

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("thirdPerson") !== null) {
        characterControls.setThirdPersonCameraActive();
    }

    characterControls.getActiveCamera().attachControl();
    characterControls.getActiveCamera().minZ = 0.1;

    CharacterInputs.setEnabled(true);

    const gravitySystem = new GravitySystem(scene);

    character3.dance();

    const headTrackingTarget = Vector3.Zero();
    const upDirection = Vector3.Zero();

    const characters = [character, character2, character3];

    scene.onBeforeRenderObservable.add(() => {
        gravitySystem.update([
            {
                name: "Planet",
                mass: kilograms(100000),
                position: ground.position,
                radius: groundRadius,
            },
        ]);
        if (characterControls.getActiveCamera() !== scene.activeCamera) {
            scene.activeCamera?.detachControl();

            const camera = characterControls.getActiveCamera();
            camera.attachControl();
            scene.activeCamera = camera;
        }

        const deltaSeconds = getDeltaSeconds(engine);
        characterControls.update(deltaSeconds);
        character2.update(deltaSeconds);
        character3.update(deltaSeconds);

        for (const characterInstance of characters) {
            const gravity = gravitySystem.getLastComputedForce(characterInstance.aggregate.body);
            if (gravity !== null && gravity.lengthSquared() > 0) {
                gravity.negateToRef(upDirection);
                const rotation = getRotationQuaternion(characterInstance.getTransform());
                alignRotationToRef(rotation, Vector3.UpReadOnly, upDirection, rotation);
            }
        }

        character.getHeadPositionToRef(headTrackingTarget);
        character2.lookAt(headTrackingTarget);
        character3.lookAt(headTrackingTarget);
    });

    return scene;
}
