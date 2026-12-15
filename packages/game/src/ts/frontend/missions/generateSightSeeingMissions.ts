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

import { lightYears } from "@cosmos-journeyer/physics";
import { getRngFromSeed } from "@cosmos-journeyer/random";
import { err, ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import { serializeUniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";

import { MissionType } from "@/backend/missions/missionSerialized";
import type { StarSystemContentModel, UniverseBackend } from "@/backend/universe/universeBackend";

import { getNeighborStarSystemCoordinates } from "@/frontend/helpers/getNeighborStarSystems";
import type { Player } from "@/frontend/player/player";

import { hashString } from "@/utils/hash";

import type { EntityMissionGenerator } from "@/modules/missions";

import type { Mission } from "./mission";
import { newSightSeeingMission } from "./sightSeeingMission";

/**
 * Generates station missions deterministically for the current hour.
 * @param stationId - Station offering the missions.
 * @param universeBackend - Universe lookup for target objects.
 * @param player - Player whose accepted and completed missions are excluded.
 * @param missionGenerators Mission offers by target content type.
 * @param timestampMillis - Timestamp in milliseconds used to select the hourly set.
 * @returns Available station and nearby-system missions not already accepted or completed.
 */
export function generateSightseeingMissions(
    stationId: DeepReadonly<UniverseObjectId>,
    universeBackend: UniverseBackend,
    player: Player,
    missionGenerators: ReadonlyMap<string, EntityMissionGenerator>,
    timestampMillis: number,
): Result<ReadonlyArray<Mission>, Error> {
    const systemContentModel = universeBackend.getSystemContentModelAt(stationId.systemCoordinates);
    if (systemContentModel === null) {
        return err(
            new Error(
                `Could not find the system associated to station with id: ${serializeUniverseObjectId(stationId)}`,
            ),
        );
    }

    const missionSeed = hashString(serializeUniverseObjectId(stationId));

    const currentHour = Math.floor(timestampMillis / 1000 / 60 / 60) % (24 * 30);

    const missions: Array<Mission> = [];

    const neighborSystems = getNeighborStarSystemCoordinates(
        systemContentModel.system.coordinates,
        lightYears(75),
        universeBackend,
    );
    neighborSystems.forEach(({ coordinates: systemCoordinates, distance }) => {
        const neighborSystemModel = universeBackend.getSystemContentModelAt(systemCoordinates);
        if (neighborSystemModel === null) {
            return;
        }

        for (const entity of neighborSystemModel.entities) {
            const generate = missionGenerators.get(entity.content.type);
            if (generate === undefined) {
                continue;
            }

            const targetId = { systemCoordinates, idInSystem: entity.id };
            const rng = getRngFromSeed(missionSeed + currentHour + hashString(serializeUniverseObjectId(targetId)));
            missions.push(
                ...generate({ stationId, targetId, placement: entity.placement, distance, rng, universeBackend }),
            );
        }
        missions.push(...generateNeutronStarFlyByMissionsInSystem(neighborSystemModel, stationId, universeBackend));
        missions.push(...generateBlackHoleFlyByMissionsInSystem(neighborSystemModel, stationId, universeBackend));
    });

    missions.push(...generateAsteroidFieldMissionsInSystem(systemContentModel, stationId, universeBackend));

    missions.push(...generateTerminatorLandingMissionsInSystem(systemContentModel, stationId, universeBackend));

    // filter missions to avoid duplicates with already accepted missions of the player
    return ok(
        missions.filter((mission) =>
            player.currentMissions
                .concat(player.completedMissions)
                .every((currentMission) => !mission.equals(currentMission)),
        ),
    );
}

/**
 * @param systemContentModel - System content and orbital-object data.
 * @param spaceStationUniverseId - Universe identifier of the station offering the mission.
 * @param universeBackend - Universe lookup for target objects.
 * @returns Fly-by missions for neutron-star targets.
 */
function generateNeutronStarFlyByMissionsInSystem(
    systemContentModel: DeepReadonly<StarSystemContentModel>,
    spaceStationUniverseId: UniverseObjectId,
    universeBackend: UniverseBackend,
): ReadonlyArray<Mission> {
    const missions: Array<Mission> = [];

    const neutronStars = systemContentModel.system.stellarObjects.filter((model) => model.type === "neutronStar");
    for (const neutronStar of neutronStars) {
        const mission = newSightSeeingMission(
            spaceStationUniverseId,
            {
                type: MissionType.SIGHT_SEEING_FLY_BY,
                objectId: {
                    systemCoordinates: systemContentModel.system.coordinates,
                    idInSystem: neutronStar.id,
                },
            },
            universeBackend,
        );

        if (mission === null) {
            continue;
        }
        missions.push(mission);
    }

    return missions;
}

/**
 * @param systemContentModel - System content and orbital-object data.
 * @param spaceStationUniverseId - Universe identifier of the station offering the mission.
 * @param universeBackend - Universe lookup for target objects.
 * @returns Fly-by missions for black-hole targets.
 */
function generateBlackHoleFlyByMissionsInSystem(
    systemContentModel: DeepReadonly<StarSystemContentModel>,
    spaceStationUniverseId: UniverseObjectId,
    universeBackend: UniverseBackend,
): ReadonlyArray<Mission> {
    const missions: Array<Mission> = [];

    const blackHoles = systemContentModel.system.stellarObjects.filter((model) => model.type === "blackHole");
    for (const blackHole of blackHoles) {
        const mission = newSightSeeingMission(
            spaceStationUniverseId,
            {
                type: MissionType.SIGHT_SEEING_FLY_BY,
                objectId: {
                    systemCoordinates: systemContentModel.system.coordinates,
                    idInSystem: blackHole.id,
                },
            },
            universeBackend,
        );

        if (mission === null) {
            continue;
        }
        missions.push(mission);
    }

    return missions;
}

/**
 * Creates asteroid-field missions for planets with rings.
 * @param systemContentModel - System content and orbital-object data.
 * @param spaceStationUniverseId - Universe identifier of the station offering the mission.
 * @param universeBackend - Universe lookup for target objects.
 * @returns Missions for valid asteroid-field targets.
 */
function generateAsteroidFieldMissionsInSystem(
    systemContentModel: DeepReadonly<StarSystemContentModel>,
    spaceStationUniverseId: UniverseObjectId,
    universeBackend: UniverseBackend,
): ReadonlyArray<Mission> {
    const missions: Array<Mission> = [];

    for (const planet of systemContentModel.system.planets) {
        if (planet.rings === null) {
            continue;
        }

        const mission = newSightSeeingMission(
            spaceStationUniverseId,
            {
                type: MissionType.SIGHT_SEEING_ASTEROID_FIELD,
                objectId: {
                    systemCoordinates: systemContentModel.system.coordinates,
                    idInSystem: planet.id,
                },
            },
            universeBackend,
        );

        if (mission === null) {
            continue;
        }
        missions.push(mission);
    }

    return missions;
}

/**
 * Creates terminator-landing missions for telluric planets without oceans.
 * @param systemContentModel - System content and orbital-object data.
 * @param spaceStationUniverseId - Universe identifier of the station offering the mission.
 * @param universeBackend - Universe lookup for target objects.
 * @returns Missions for eligible landing targets.
 */
function generateTerminatorLandingMissionsInSystem(
    systemContentModel: DeepReadonly<StarSystemContentModel>,
    spaceStationUniverseId: UniverseObjectId,
    universeBackend: UniverseBackend,
): ReadonlyArray<Mission> {
    const missions: Array<Mission> = [];

    for (const planet of systemContentModel.system.planets) {
        if (planet.type !== "telluricPlanet") {
            continue;
        }

        if (planet.ocean !== null) {
            continue;
        }

        const mission = newSightSeeingMission(
            spaceStationUniverseId,
            {
                type: MissionType.SIGHT_SEEING_TERMINATOR_LANDING,
                objectId: {
                    systemCoordinates: systemContentModel.system.coordinates,
                    idInSystem: planet.id,
                },
            },
            universeBackend,
        );

        if (mission === null) {
            continue;
        }
        missions.push(mission);
    }

    return missions;
}
