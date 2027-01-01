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

import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";

import { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadRenderingAssets } from "@/frontend/assets/renderingAssets";
import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { TtsMock } from "@/frontend/audio/tts";
import { ClusteredLightingSystem } from "@/frontend/helpers/clusteredLightingSystem";
import { generateSightseeingMissions } from "@/frontend/missions/generateSightSeeingMissions";
import { Player } from "@/frontend/player/player";
import { ShipControls } from "@/frontend/spaceship/shipControls";
import { Spaceship } from "@/frontend/spaceship/spaceship";
import { NotificationManagerMock } from "@/frontend/ui/notificationManager";
import { SpaceStationLayer } from "@/frontend/ui/spaceStation/spaceStationLayer";

import { addToWindow } from "@/utils/addToWindow";
import { getPhysicsEngineV2 } from "@/utils/physicsEngineV2";

import { I18n } from "@/i18n";
import { generateSpaceStationModel } from "@/modules/orbitalFacilities/proceduralGeneration/spaceStationModelGenerator";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for inspecting the station interface.
 */
export async function createSpaceStationUIScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;

    await enablePhysics(scene, { gravity: Vector3.Zero() });

    const t = (await I18n.New()).getT();

    const assets = await loadRenderingAssets(scene, progressMonitor);

    const soundPlayer = new SoundPlayerMock();
    const tts = new TtsMock();
    const notificationManager = new NotificationManagerMock();

    const systemEntityBackend = new SystemEntityBackend();
    const systemDatabase = new UniverseBackend(systemEntityBackend);

    const player = Player.Default(systemDatabase);

    const serializedSpaceship = player.serializedSpaceships.shift();
    if (serializedSpaceship === undefined) {
        throw new Error("No spaceship found in player data");
    }

    const spaceship = await Spaceship.Deserialize(
        serializedSpaceship,
        player.spareSpaceshipComponents,
        scene,
        assets,
        soundPlayer,
        getPhysicsEngineV2(scene),
    );
    const clusteredLightingSystem = new ClusteredLightingSystem(scene);
    clusteredLightingSystem.registerRegion(spaceship);
    player.instancedSpaceships.push(spaceship);

    const shipControls = new ShipControls(spaceship, scene, soundPlayer, tts, notificationManager, t);

    const camera = shipControls.thirdPersonCamera;
    camera.attachControl();
    scene.activeCamera = camera;

    const encyclopaedia = new EncyclopaediaGalacticaLocal(systemDatabase);

    const spaceStationUI = new SpaceStationLayer(
        player,
        encyclopaedia,
        systemDatabase,
        new Map(),
        (stationId) => generateSightseeingMissions(stationId, systemDatabase, player, new Map(), Date.now()),
        soundPlayer,
        notificationManager,
        t,
    );

    const systemContent = getLoneStarSystem();

    const stationModel = generateSpaceStationModel(
        "station",
        42,
        systemContent.system.stellarObjects[0],
        systemContent.system,
    );

    spaceStationUI.setStation(
        { idInSystem: stationModel.id, systemCoordinates: systemContent.system.coordinates },
        stationModel.name,
        player,
    );
    spaceStationUI.setVisibility(true);

    clusteredLightingSystem.update(camera);
    scene.onBeforeRenderObservable.add(() => {
        clusteredLightingSystem.update(camera);
    });

    addToWindow("player", player);

    return scene;
}
