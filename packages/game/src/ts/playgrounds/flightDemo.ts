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

import { Color3, DirectionalLight, Matrix, MeshBuilder, PBRMaterial } from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { randRange } from "@cosmos-journeyer/random";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadRenderingAssets } from "@/frontend/assets/renderingAssets";
import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { TtsMock } from "@/frontend/audio/tts";
import { ClusteredLightingSystem } from "@/frontend/helpers/clusteredLightingSystem";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { attachImageProcessingPipeline } from "@/frontend/postProcesses/imageProcessingPipeline";
import { ShipControls } from "@/frontend/spaceship/shipControls";
import { SpaceShipControlsInputs } from "@/frontend/spaceship/spaceShipControlsInputs";
import { NotificationManagerMock } from "@/frontend/ui/notificationManager";

import { I18n } from "@/i18n";

import { enablePhysics, enableShadows } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for testing spaceship flight controls.
 */
export async function createFlightDemoScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.defaultCursor = "crosshair";
    const t = (await I18n.New()).getT();

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const assets = await loadRenderingAssets(scene, progressMonitor);

    const soundPlayer = new SoundPlayerMock();
    const tts = new TtsMock();
    const notificationManager = new NotificationManagerMock();

    const ship = await ShipControls.CreateDefault(scene, assets, tts, soundPlayer, notificationManager, t);
    const clusteredLightingSystem = new ClusteredLightingSystem(scene);
    clusteredLightingSystem.registerRegion(ship.getSpaceship());

    const initialCamera = ship.getActiveCamera();
    initialCamera.minZ = 0.1;
    initialCamera.attachControl();

    scene.activeCamera = initialCamera;

    SpaceShipControlsInputs.setEnabled(true);

    const sun = new DirectionalLight("sun", new Vector3(1, -1, 0), scene);

    const hemi = new HemisphericLight("hemi", Vector3.Up(), scene);
    hemi.intensity = 0.1;

    const box = MeshBuilder.CreateBox("box", { size: 50 }, scene);

    const range = 5e3;
    const instanceCount = 10_000;
    const matrixBuffer = new Float32Array(instanceCount * 16);
    for (let i = 0; i < instanceCount; i++) {
        matrixBuffer.set(
            Matrix.Translation(
                randRange(-range, range, Math.random, 0),
                randRange(-range, range, Math.random, 0),
                randRange(-range, range, Math.random, 0),
            ).m,
            i * 16,
        );
    }
    box.thinInstanceSetBuffer("matrix", matrixBuffer, 16, true);

    const material = new PBRMaterial("material", scene);
    material.albedoColor = new Color3(0.5, 0.5, 0.5);
    material.metallic = 1.0;
    material.roughness = 0.5;
    material.useGLTFLightFalloff = true;

    box.material = material;

    enableShadows(sun, { maxZ: 3e3 });

    clusteredLightingSystem.update(initialCamera);
    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(engine);
        ship.update(deltaSeconds);

        const camera = ship.getActiveCamera();
        if (scene.activeCamera !== camera) {
            scene.activeCamera?.detachControl();
            camera.attachControl();
            scene.activeCamera = camera;
        }

        clusteredLightingSystem.update(camera);
    });

    attachImageProcessingPipeline(scene, ship.getCameras());

    return scene;
}
