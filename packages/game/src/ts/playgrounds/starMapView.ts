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
import { Scene } from "@babylonjs/core/scene";
import { StarSystemCoordinatesSchema } from "@cosmos-journeyer/universe-model";

import { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import { loadParticleTextures } from "@/frontend/assets/textures/particles";
import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { MissionService } from "@/frontend/missions/missionService";
import { Player } from "@/frontend/player/player";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import { StarMapView } from "@/frontend/starmap/starMapView";
import { NotificationManagerMock } from "@/frontend/ui/notificationManager";

import { jsonSafeParse } from "@/utils/json";

import { I18n } from "@/i18n";

/**
 * @param engine - Rendering engine.
 * @param progressMonitor - Asset-loading progress.
 * @returns Scene for testing star-map navigation and routing.
 */
export async function createStarMapViewScene(
    engine: AbstractEngine,
    progressMonitor: ILoadingProgressMonitor,
): Promise<Scene> {
    const t = (await I18n.New()).getT();

    const systemEntityBackend = new SystemEntityBackend();
    const universeBackend = new UniverseBackend(systemEntityBackend);

    const systemContent = getLoneStarSystem();
    universeBackend.registerAuthoredSystem(systemContent.system);
    universeBackend.registerAuthoredEntities(systemContent.system.coordinates, systemContent.entities);

    const player = Player.Default(universeBackend, new MissionService());

    const encyclopaediaGalactica = new EncyclopaediaGalacticaLocal(universeBackend);

    const soundPlayerMock = new SoundPlayerMock();
    const notificationManager = new NotificationManagerMock();

    const scene = new Scene(engine, { useFloatingOrigin: true });
    scene.useRightHandedSystem = true;
    scene.clearColor.set(0, 0, 0, 1);

    const particleTextures = await loadParticleTextures(engine, progressMonitor);

    const starMap = new StarMapView(
        player,
        scene,
        particleTextures,
        encyclopaediaGalactica,
        universeBackend,
        soundPlayerMock,
        notificationManager,
        new StarMapSystemInfoRegistry(),
        t,
    );
    starMap.setCurrentStarSystem(systemContent.system.coordinates, true);

    // Get system coordinates from URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const customSystemCoordinates = urlParams.get("systemCoordinates");

    if (urlParams.get("freeze") !== null) {
        starMap.setFadeDurations(0, 0);
    }

    // If system parameter was provided, focus on the specified system
    if (customSystemCoordinates !== null) {
        const systemCoordinates = jsonSafeParse(decodeURIComponent(customSystemCoordinates));
        if (systemCoordinates === null) {
            throw new Error("Invalid system coordinates json provided in URL parameters.");
        }

        starMap.focusOnSystem(StarSystemCoordinatesSchema.parse(systemCoordinates), true);
    }

    starMap.attachControl();

    return scene;
}
