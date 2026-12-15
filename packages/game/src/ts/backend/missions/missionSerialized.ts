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

import { UniverseObjectIdSchema } from "@cosmos-journeyer/universe-model";
import { z } from "zod";

import { MissionNodeSerializedSchema } from "./missionNodeSerialized";

/**
 * Open mission category identifier. Mission categories are registered with
 * presentation metadata by the mission service and may be introduced by modules.
 */
export type MissionType = string;

/** Built-in sightseeing category identifiers preserved for save compatibility. */
export const SightSeeingMissionType = {
    FLY_BY: "sightSeeingFlyBy",
    TERMINATOR_LANDING: "sightSeeingTerminatorLanding",
} as const;

/** Legacy identifier retained for migrating old asteroid-field missions into their module. */
export const LegacyAsteroidFieldMissionTypeId = "sightSeeingAsteroidField";

/**
 * @param type - Legacy numeric identifier or current mission type string.
 * @returns Mapped type for identifiers 0–2; unknown values pass through as strings for schema validation.
 */
function preprocessLegacyMissionType(type: unknown): unknown {
    if (typeof type !== "number") {
        return type;
    }

    switch (type) {
        case 0:
            return SightSeeingMissionType.FLY_BY;
        case 1:
            return SightSeeingMissionType.TERMINATOR_LANDING;
        case 2:
            return LegacyAsteroidFieldMissionTypeId;
        default:
            return type;
    }
}

export const MissionSerializedSchema = z.object({
    missionGiver: UniverseObjectIdSchema,
    tree: MissionNodeSerializedSchema,
    reward: z.number().default(0),
    type: z
        .preprocess((value) => preprocessLegacyMissionType(value), z.string())
        .default(SightSeeingMissionType.FLY_BY),
});

/**
 * Serialized mission object as stored in save files
 */
export type MissionSerialized = z.infer<typeof MissionSerializedSchema>;
