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

import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";

import type { MissionType } from "@/backend/missions/missionSerialized";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import { wrapVector3 } from "@/frontend/helpers/algebra";

import { Mission } from "./mission";
import type { MissionNode } from "./nodes/missionNode";

/**
 * Computes the reward for a sightseeing mission targeting an object.
 * @param missionGiver - Station offering the mission.
 * @param targetObjectId - Object the mission focuses on.
 * @param universeBackend - Universe lookup for distances and stellar object types.
 * @returns Reward in credits.
 */
export function computeMissionReward(
    missionGiver: UniverseObjectId,
    targetObjectId: UniverseObjectId,
    universeBackend: UniverseBackend,
): number {
    const missionGiverGalacticCoordinates = wrapVector3(
        universeBackend.getSystemGalacticPosition(missionGiver.systemCoordinates),
    );
    const targetGalacticCoordinates = wrapVector3(
        universeBackend.getSystemGalacticPosition(targetObjectId.systemCoordinates),
    );
    const distanceLy = Vector3.Distance(missionGiverGalacticCoordinates, targetGalacticCoordinates);

    let reward = Math.max(5_000, 1000 * Math.ceil(distanceLy));
    const targetModel = universeBackend.getObjectModel(targetObjectId);
    if (
        targetModel !== null &&
        targetModel.type === "orbitalObject" &&
        (targetModel.object.type === "neutronStar" || targetModel.object.type === "blackHole")
    ) {
        reward *= 1.5;
    }

    return reward;
}

/**
 * Builds a sightseeing mission from a provider-constructed task tree.
 * @param missionGiver - Station offering the mission.
 * @param missionType - Registered mission category identifier.
 * @param targetObjectId - Target object used to compute the reward.
 * @param missionTree - Task tree built by the provider.
 * @param universeBackend - Universe lookup for distances and stellar object types.
 * @returns The new mission.
 */
export function createMission(
    missionGiver: UniverseObjectId,
    missionType: MissionType,
    targetObjectId: UniverseObjectId,
    missionTree: MissionNode,
    universeBackend: UniverseBackend,
): Mission {
    const reward = computeMissionReward(missionGiver, targetObjectId, universeBackend);
    return new Mission(missionTree, reward, missionGiver, missionType);
}
