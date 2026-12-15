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

import type { TFunction } from "i18next";

import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import type { Mission } from "@/frontend/missions/mission";
import type { Player } from "@/frontend/player/player";

import { MissionContainer } from "./missionContainer";

/**
 * @param missions Offers available at this station.
 * @param player Player accepting the missions.
 * @param universeBackend Universe used to describe mission targets.
 * @param soundPlayer Sound player for mission actions.
 * @param t Translation function for mission labels.
 * @returns The station's mission list.
 */
export function generateMissionsDom(
    missions: ReadonlyArray<Mission>,
    player: Player,
    universeBackend: UniverseBackend,
    soundPlayer: ISoundPlayer,
    t: TFunction,
): HTMLDivElement {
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

    missions.forEach((mission) => {
        const missionContainer = new MissionContainer(mission, player, universeBackend, soundPlayer, t);
        missionList.appendChild(missionContainer.rootNode);
    });

    const terraformationMissionH3 = document.createElement("h3");
    terraformationMissionH3.innerText = "Terraformation";
    htmlRoot.appendChild(terraformationMissionH3);

    const tradingMissionH3 = document.createElement("h3");
    tradingMissionH3.innerText = "Trading";
    htmlRoot.appendChild(tradingMissionH3);

    return htmlRoot;
}
