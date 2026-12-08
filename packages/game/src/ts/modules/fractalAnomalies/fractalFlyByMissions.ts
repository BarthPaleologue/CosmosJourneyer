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

import type { ProceduralMissionContext } from "../missions";
import { fractalContentGenerators } from "./proceduralGeneration/fractalContentGenerators";

/**
 * Samples nearby fractal fly-bys for the station's current rotation.
 * @param context Mission board inputs for the target system.
 * @returns Offers for the fractal targets selected in this rotation.
 */
export function generateFractalFlyByMissions(context: Readonly<ProceduralMissionContext>): ReadonlyArray<Mission> {
    const { stationId, targetSystem, targetPosition, distance, rng, universeBackend } = context;
    const anomalies = targetSystem.entities.filter(
        (entity) => entity.placement.type === "inOrbit" && fractalContentGenerators.has(entity.content.type),
    );
    const missions: Array<Mission> = [];
    for (const [index, anomaly] of anomalies.entries()) {
        if (!uniformRandBool(1.0 / (1.0 + 1.5 * distance), rng, 38 + index + targetPosition.length())) {
            continue;
        }

        const mission = newSightSeeingMission(
            stationId,
            {
                type: MissionType.SIGHT_SEEING_FLY_BY,
                objectId: {
                    systemCoordinates: targetSystem.system.coordinates,
                    idInSystem: anomaly.id,
                },
            },
            universeBackend,
        );

        if (mission !== null) {
            missions.push(mission);
        }
    }

    return missions;
}
