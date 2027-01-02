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

import type { z } from "zod";

import type { MissionType } from "@/backend/missions/missionSerialized";

import type { MissionProvider } from "@/frontend/missions/missionProvider";
import type { MissionTypeDescriptor } from "@/frontend/missions/missionTypes";
import type { MissionNodeRegistration } from "@/frontend/missions/nodes/missionNodeRegistry";

export interface MissionsExtensionPoint {
    /**
     * @param type Stable serialized mission node discriminator.
     * @param registration Schema and typed deserializer for the node payload.
     */
    registerNodeType<TType extends string, TSchema extends z.ZodType<{ type: TType }>>(
        type: TType,
        registration: MissionNodeRegistration<TSchema>,
    ): void;

    /**
     * @param type Stable serialized mission node discriminator to remove.
     */
    unregisterNodeType(type: string): void;

    /**
     * @param type Mission category identifier stored in saves and mission instances.
     * @param descriptor Localized presentation metadata.
     */
    registerType(type: MissionType, descriptor: MissionTypeDescriptor): void;

    /**
     * @param type Mission category identifier to remove.
     */
    unregisterType(type: MissionType): void;

    /**
     * @param id Stable provider identifier used to isolate deterministic random streams.
     * @param provider Mission provider contributing offers to station boards.
     */
    registerProvider(id: string, provider: MissionProvider): void;

    /**
     * @param id Stable provider identifier to remove.
     */
    unregisterProvider(id: string): void;
}
