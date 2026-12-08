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

import { ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import { generateSightseeingMissions } from "@/frontend/missions/generateSightSeeingMissions";
import type { Player } from "@/frontend/player/player";

import type { ProceduralMissionGenerator } from "@/modules/missions";

import { MissionContainer } from "./missionContainer";

/**
 * Generates all missions available at the given space station for the player. Missions are generated based on the current timestamp (hourly basis).
 * @param stationId Universe identifier of the station offering the missions
 * @param player The player for which the missions are generated
 * @param universeBackend Backend used to resolve the station's star system.
 * @param missionGenerators Procedural mission providers registered by modules.
 * @param soundPlayer Sound player passed to each mission entry.
 * @param t Translation function for mission labels and actions.
 * @returns Mission entries, or an error when the station system cannot be resolved.
 */
export function generateMissionsDom(
    stationId: DeepReadonly<UniverseObjectId>,
    player: Player,
    universeBackend: UniverseBackend,
    missionGenerators: ReadonlyArray<ProceduralMissionGenerator>,
    soundPlayer: ISoundPlayer,
    t: TFunction,
): Result<HTMLDivElement, Error> {
    const sightSeeingMissionsResult = generateSightseeingMissions(
        stationId,
        universeBackend,
        player,
        missionGenerators,
        Date.now(),
    );
    if (!sightSeeingMissionsResult.success) {
        return sightSeeingMissionsResult;
    }

    const sightSeeingMissions = sightSeeingMissionsResult.value;

    const htmlRoot = document.createElement("div");

    const missionH2 = document.createElement("h2");
    missionH2.innerText = "Missions";
    htmlRoot.appendChild(missionH2);

    const explorationMissionH3 = document.createElement("h3");
    explorationMissionH3.innerText = "Exploration";
    htmlRoot.appendChild(explorationMissionH3);

    const missionList = document.createElement("div");
    missionList.className = "missionList";
    htmlRoot.appendChild(missionList);

    sightSeeingMissions.forEach((mission) => {
        const missionContainer = new MissionContainer(mission, player, universeBackend, soundPlayer, t);
        missionList.appendChild(missionContainer.rootNode);
    });

    const terraformationMissionH3 = document.createElement("h3");
    terraformationMissionH3.innerText = "Terraformation";
    htmlRoot.appendChild(terraformationMissionH3);

    const tradingMissionH3 = document.createElement("h3");
    tradingMissionH3.innerText = "Trading";
    htmlRoot.appendChild(tradingMissionH3);

    return ok(htmlRoot);
}
