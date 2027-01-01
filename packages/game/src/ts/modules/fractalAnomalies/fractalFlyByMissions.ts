//  This file is part of Cosmos Journeyer
//
//  Copyright (C) 2026 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>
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

import { uniformRandBool } from "@cosmos-journeyer/random";

import { MissionType } from "@/backend/missions/missionSerialized";

import type { Mission } from "@/frontend/missions/mission";
import { newSightSeeingMission } from "@/frontend/missions/sightSeeingMission";

import type { EntityMissionContext } from "../missions";

/**
 * @param context One nearby fractal and the station's current rotation.
 * @returns A fly-by offer if the orbiting fractal was selected.
 */
export function generateFractalFlyByMissions(context: Readonly<EntityMissionContext>): ReadonlyArray<Mission> {
    const { stationId, targetId, placement, distance, rng, universeBackend } = context;
    if (placement.type !== "inOrbit" || !uniformRandBool(1 / (1 + 1.5 * distance), rng, 0)) {
        return [];
    }

    const mission = newSightSeeingMission(
        stationId,
        { type: MissionType.SIGHT_SEEING_FLY_BY, objectId: targetId },
        universeBackend,
    );
    return mission === null ? [] : [mission];
}
