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

import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { lightYears } from "@cosmos-journeyer/physics";
import type { LightYears } from "@cosmos-journeyer/physics";
import { getRngFromSeed } from "@cosmos-journeyer/random";
import { err, ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import { serializeStarSystemCoordinates, serializeUniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";

import type { StarSystemContentModel, UniverseBackend } from "@/backend/universe/universeBackend";

import { wrapVector3 } from "@/frontend/helpers/algebra";
import { getNeighborStarSystemCoordinates } from "@/frontend/helpers/getNeighborStarSystems";

import { hashString } from "@/utils/hash";

import type { Mission, MissionHistory } from "./mission";
import type { RegisteredMissionProvider } from "./missionProvider";

type CandidateSystem = {
    readonly model: DeepReadonly<StarSystemContentModel>;
    readonly distance: LightYears;
    readonly position: Vector3;
};

/**
 * Generates station missions deterministically for the current hour using registered providers.
 * @param stationId - Station offering the missions.
 * @param universeBackend - Universe lookup for target objects.
 * @param player - Player whose accepted and completed missions are excluded.
 * @param timestampMillis - Timestamp in milliseconds used to select the hourly set.
 * @param providers - Registered mission providers in registration order.
 * @returns Available station and nearby-system missions not already accepted or completed.
 */
export function generateStationMissions(
    stationId: DeepReadonly<UniverseObjectId>,
    universeBackend: UniverseBackend,
    player: MissionHistory,
    timestampMillis: number,
    providers: ReadonlyArray<RegisteredMissionProvider>,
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

    const localPosition = wrapVector3(universeBackend.getSystemGalacticPosition(stationId.systemCoordinates));
    const candidates: Array<CandidateSystem> = [
        {
            model: systemContentModel,
            distance: lightYears(0),
            position: localPosition,
        },
    ];

    const neighborSystems = getNeighborStarSystemCoordinates(
        systemContentModel.system.coordinates,
        lightYears(75),
        universeBackend,
    );
    for (const { coordinates: systemCoordinates, position, distance } of neighborSystems) {
        const neighborSystemModel = universeBackend.getSystemContentModelAt(systemCoordinates);
        if (neighborSystemModel === null) {
            continue;
        }

        candidates.push({
            model: neighborSystemModel,
            distance,
            position,
        });
    }

    const missions: Array<Mission> = [];
    for (const { id, provider } of providers) {
        for (const candidate of candidates) {
            const streamSeed = hashString(
                `${missionSeed}/${currentHour}/${id}/${serializeStarSystemCoordinates(candidate.model.system.coordinates)}`,
            );
            const context = {
                missionGiver: stationId,
                targetSystem: candidate.model,
                universeBackend,
                distance: candidate.distance,
                systemPosition: candidate.position,
                rng: getRngFromSeed(streamSeed),
            };

            try {
                missions.push(...provider(context));
            } catch (error) {
                console.warn(
                    `Mission provider "${id}" failed for system ${serializeStarSystemCoordinates(candidate.model.system.coordinates)}:`,
                    error,
                );
            }
        }
    }

    // filter missions to avoid duplicates with already accepted missions of the player
    return ok(
        missions.filter((mission) =>
            player.currentMissions
                .concat(player.completedMissions)
                .every((currentMission) => !mission.equals(currentMission)),
        ),
    );
}
