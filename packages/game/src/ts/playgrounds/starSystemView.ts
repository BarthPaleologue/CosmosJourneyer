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
import { seconds } from "@cosmos-journeyer/physics";

import { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getAlphaTestisSystemModel } from "@/backend/universe/customSystems/alphaTestis";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { ModuleAssets } from "@/frontend/assets/moduleAssets";
import { loadRenderingAssets } from "@/frontend/assets/renderingAssets";
import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { TtsMock } from "@/frontend/audio/tts";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { positionNearObjectBrightSide } from "@/frontend/helpers/positionNearObject";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { MissionService } from "@/frontend/missions/missionService";
import { Player } from "@/frontend/player/player";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import { StarSystemView } from "@/frontend/starSystemView";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";
import { NotificationManagerMock } from "@/frontend/ui/notificationManager";
import type { INotificationManager } from "@/frontend/ui/notificationManager";
import { LandingPadSize } from "@/frontend/universe/orbitalFacility/landingPadProvider";
import { TerrainSystemCpu } from "@/frontend/universe/planets/telluricPlanet/terrain/system/terrainSystemCpu";

import { I18n } from "@/i18n";
import { AsteroidFieldsModule } from "@/modules/asteroidFields";
import { OrbitalFacilitiesModule } from "@/modules/orbitalFacilities";
import { Settings } from "@/settings";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for testing the star-system view.
 */
export async function createStarSystemViewScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const i18n = await I18n.New();
    const t = i18n.getT();

    const systemEntityBackend = new SystemEntityBackend();
    const universeBackend = new UniverseBackend(systemEntityBackend);

    const encyclopaedia = new EncyclopaediaGalacticaLocal(universeBackend);

    const systemEntityLoader = new SystemEntityLoader();
    const systemEntityProcessors = new SystemEntityProcessors();
    const missions = new MissionService();
    const gameModuleApi = createGameModuleApi(
        universeBackend,
        systemEntityLoader,
        systemEntityProcessors,
        new ModuleAssetRegistry(),
        new StarMapSystemInfoRegistry(),
        i18n,
        missions,
    );
    OrbitalFacilitiesModule.setup(gameModuleApi);
    AsteroidFieldsModule.setup(gameModuleApi);
    const authoredSystem = getAlphaTestisSystemModel();
    universeBackend.registerAuthoredSystem(authoredSystem.system);
    universeBackend.registerAuthoredEntities(authoredSystem.system.coordinates, authoredSystem.entities);

    const player = Player.Default(universeBackend, missions);

    const soundPlayerMock = new SoundPlayerMock();

    const ttsMock = new TtsMock();
    const notificationManager: INotificationManager = new NotificationManagerMock();

    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    const havokPlugin = await enablePhysics(scene, { gravity: Vector3.Zero() });

    const assets = await loadRenderingAssets(scene, progressMonitor);
    const moduleAssets = new ModuleAssets([]);
    const terrainSystemResult = await TerrainSystemCpu.New(Settings.VERTEX_RESOLUTION);
    if (!terrainSystemResult.success) {
        throw terrainSystemResult.error;
    }
    const terrainSystem = terrainSystemResult.value;

    const starSystemView = new StarSystemView(
        scene,
        player,
        engine,
        havokPlugin,
        encyclopaedia,
        universeBackend,
        missions,
        systemEntityLoader,
        systemEntityProcessors,
        soundPlayerMock,
        ttsMock,
        notificationManager,
        assets,
        moduleAssets,
        terrainSystem,
        t,
        progressMonitor,
    );

    await starSystemView.resetPlayer(player);

    await starSystemView.switchToSpaceshipControls();

    const loadResult = await starSystemView.loadStarSystem(authoredSystem);
    if (!loadResult.success) {
        throw loadResult.error;
    }

    starSystemView.initStarSystem(seconds(0));

    const shipControls = starSystemView.getSpaceshipControls();

    const urlParams = new URLSearchParams(window.location.search);
    const spawnLocationParam = urlParams.get("spawnLocation");
    switch (spawnLocationParam) {
        case "atStation": {
            const facility = starSystemView.getStarSystem().getLandableFacilities()[0];
            const landingPad = facility
                ?.getLandingPadProvider()
                .handleLandingRequest({ minimumPadSize: LandingPadSize.SMALL });
            if (facility !== undefined && landingPad !== null && landingPad !== undefined) {
                shipControls.spawnOnPad(facility, landingPad);
                shipControls.syncCameraTransform();
            }
            break;
        }
        case "aroundMoon": {
            const moon = starSystemView.getStarSystem().getPlanetaryMassObjects()[3];
            if (moon === undefined) {
                console.warn("Moon not found, spawning near star instead");
                break;
            }
            positionNearObjectBrightSide(shipControls, moon, starSystemView.getStarSystem(), 3);
            break;
        }
        case "aroundStar":
        case null:
        default:
            positionNearObjectBrightSide(
                starSystemView.getSpaceshipControls(),
                starSystemView.getStarSystem().getStellarObjects()[0],
                starSystemView.getStarSystem(),
                3,
            );
            break;
    }

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(scene.getEngine());
        notificationManager.update(deltaSeconds);
    });

    return starSystemView.scene;
}
