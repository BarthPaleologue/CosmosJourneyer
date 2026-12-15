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
import { starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";

import { SightSeeingMissionType } from "@/backend/missions/missionSerialized";

import type { Mission } from "./mission";
import { createMission } from "./missionCreation";
import type { MissionGenerationContext } from "./missionProvider";
import { MissionFlyByNode } from "./nodes/actions/sightseeing/missionFlyByNode";
import { MissionTerminatorLandingNode } from "./nodes/actions/sightseeing/missionTerminatorLandingNode";

/**
 * @param objectId Target of the fly-by mission.
 * @param context Generation context providing giver, universe lookup, and category.
 * @returns A fly-by mission around the target.
 */
function createFlyByMission(objectId: UniverseObjectId, context: MissionGenerationContext): Mission {
    return createMission(
        context.missionGiver,
        SightSeeingMissionType.FLY_BY,
        objectId,
        new MissionFlyByNode(objectId),
        context.universeBackend,
    );
}

/**
 * Proposes fly-by missions for anomalies and compact stellar objects in neighboring systems.
 * @param context Generation context for a candidate system.
 * @returns Fly-by missions available in that system.
 */
export function generateFlyByMissions(context: MissionGenerationContext): ReadonlyArray<Mission> {
    const systemCoordinates = context.targetSystem.system.coordinates;
    if (starSystemCoordinatesEquals(systemCoordinates, context.missionGiver.systemCoordinates)) {
        return [];
    }

    const missions: Array<Mission> = [];

    context.targetSystem.system.anomalies.forEach((anomaly, anomalyIndex) => {
        const probability = 1.0 / (1.0 + 1.5 * context.distance);
        if (!uniformRandBool(probability, context.rng, 38 + anomalyIndex + context.systemPosition.length())) {
            return;
        }

        const objectId: UniverseObjectId = {
            systemCoordinates,
            idInSystem: anomaly.id,
        };
        missions.push(createFlyByMission(objectId, context));
    });

    for (const stellarObject of context.targetSystem.system.stellarObjects) {
        if (stellarObject.type !== "neutronStar" && stellarObject.type !== "blackHole") {
            continue;
        }

        missions.push(
            createFlyByMission(
                {
                    systemCoordinates,
                    idInSystem: stellarObject.id,
                },
                context,
            ),
        );
    }

    return missions;
}

/**
 * Proposes terminator landing missions for local telluric planets without oceans.
 * @param context Generation context for a candidate system.
 * @returns Terminator landing missions available in the mission giver's system.
 */
export function generateTerminatorLandingMissions(context: MissionGenerationContext): ReadonlyArray<Mission> {
    const systemCoordinates = context.targetSystem.system.coordinates;
    if (!starSystemCoordinatesEquals(systemCoordinates, context.missionGiver.systemCoordinates)) {
        return [];
    }

    const missions: Array<Mission> = [];
    for (const planet of context.targetSystem.system.planets) {
        if (planet.type !== "telluricPlanet" || planet.ocean !== null) {
            continue;
        }

        const objectId: UniverseObjectId = {
            systemCoordinates,
            idInSystem: planet.id,
        };
        missions.push(
            createMission(
                context.missionGiver,
                SightSeeingMissionType.TERMINATOR_LANDING,
                objectId,
                new MissionTerminatorLandingNode(objectId),
                context.universeBackend,
            ),
        );
    }

    return missions;
}
