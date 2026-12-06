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
import type { StarSystemModel } from "@cosmos-journeyer/universe-model";

import { CosmosJourneyerBackendLocal } from "@/backend/backendLocal";
import { EncyclopaediaGalacticaManager } from "@/backend/encyclopaedia/encyclopaediaGalacticaManager";
import { getEclipseTestSystemModel } from "@/backend/universe/customSystems/eclipseTest";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { loadRenderingAssets } from "@/frontend/assets/renderingAssets";
import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { TtsMock } from "@/frontend/audio/tts";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { positionNearObjectBrightSide } from "@/frontend/helpers/positionNearObject";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { Player } from "@/frontend/player/player";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import { StarSystemView } from "@/frontend/starSystemView";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";
import { NotificationManagerMock } from "@/frontend/ui/notificationManager";
import type { INotificationManager } from "@/frontend/ui/notificationManager";
import { TerrainSystemCpu } from "@/frontend/universe/planets/telluricPlanet/terrain/system/terrainSystemCpu";

import { I18n } from "@/i18n";
import { getChronosModel } from "@/modules/chronos/chronos";
import type { ProceduralMissionGenerator } from "@/modules/missions";
import { getBuiltinModules, setupModules } from "@/modules/moduleLoader";
import { getVestaModel } from "@/modules/vesta/vesta";
import { Settings } from "@/settings";

import { enablePhysics } from "./utils";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for exploring the authored system selected by the URL.
 */
export async function createCustomSystemScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const i18n = await I18n.New();
    const t = i18n.getT();

    const urlParams = new URLSearchParams(window.location.search);
    const systemKey = urlParams.get("system");

    const systemEntityProcessors = new SystemEntityProcessors();
    const backendResult = await CosmosJourneyerBackendLocal.New(systemEntityProcessors.discovery);
    if (!backendResult.success) {
        throw backendResult.error;
    }

    const backend = backendResult.value;

    const systemEntityLoader = new SystemEntityLoader();

    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    const moduleAssetRegistry = new ModuleAssetRegistry();

    const missionGenerators: Array<ProceduralMissionGenerator> = [];
    const gameModuleApi = createGameModuleApi(
        backend.universe,
        systemEntityLoader,
        systemEntityProcessors,
        moduleAssetRegistry,
        new StarMapSystemInfoRegistry(),
        missionGenerators,
        i18n,
    );
    const moduleSetupResult = setupModules(getBuiltinModules(), gameModuleApi);
    if (!moduleSetupResult.success) {
        throw moduleSetupResult.error;
    }

    let systemModel: StarSystemModel;
    if (systemKey === "chronos") {
        const chronos = getChronosModel();
        systemModel = chronos.systemModel;
    } else if (systemKey === "vesta") {
        const vesta = getVestaModel();
        systemModel = vesta.starSystem;
    } else if (systemKey === "eclipseTest") {
        systemModel = getEclipseTestSystemModel();
    } else {
        const loneStar = getLoneStarSystem();
        systemModel = loneStar.system;
        backend.universe.registerAuthoredEntities(systemModel.coordinates, loneStar.entities);
    }

    backend.universe.registerAuthoredSystem(systemModel);
    const systemContentModel = backend.universe.getSystemContentModelAt(systemModel.coordinates);
    if (systemContentModel === null) {
        throw new Error("Cannot find the registered custom system");
    }
    const entityModels = systemContentModel.entities;

    const player = Player.Default(backend.universe);

    const encyclopaediaManager = new EncyclopaediaGalacticaManager();

    const soundPlayerMock = new SoundPlayerMock();

    const ttsMock = new TtsMock();
    const notificationManager: INotificationManager = new NotificationManagerMock();

    const havokPlugin = await enablePhysics(scene, { gravity: Vector3.Zero() });

    const [assets, moduleAssetsResult] = await Promise.all([
        loadRenderingAssets(scene, progressMonitor),
        moduleAssetRegistry.load(scene, progressMonitor),
    ]);
    if (!moduleAssetsResult.success) {
        throw moduleAssetsResult.error;
    }
    const moduleAssets = moduleAssetsResult.value;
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
        encyclopaediaManager,
        backend.universe,
        systemEntityLoader,
        systemEntityProcessors,
        missionGenerators,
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

    const loadResult = await starSystemView.loadStarSystem({ system: systemModel, entities: entityModels });
    if (!loadResult.success) {
        throw loadResult.error;
    }

    starSystemView.initStarSystem(seconds(0));

    const spawnEntityId = urlParams.get("spawnAtEntity");
    const spawnEntity = starSystemView
        .getStarSystem()
        .getSystemEntities()
        .find((entity) => entity.model.id === spawnEntityId);
    const entityTarget =
        spawnEntity === undefined ? undefined : systemEntityProcessors.targeting.dispatch(spawnEntity)[0];
    positionNearObjectBrightSide(
        starSystemView.getSpaceshipControls(),
        entityTarget ?? starSystemView.getStarSystem().getStellarObjects()[0],
        starSystemView.getStarSystem(),
        3,
    );
    if (entityTarget !== undefined) {
        starSystemView.setTarget(entityTarget);
    }
    starSystemView.getSpaceshipControls().syncCameraTransform();

    scene.onBeforeRenderObservable.add(() => {
        const deltaSeconds = getDeltaSeconds(scene.getEngine());
        notificationManager.update(deltaSeconds);
    });

    return starSystemView.scene;
}
