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

import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";
import type { z } from "zod";

import type { MissionNodeSerialized } from "@/backend/missions/missionNodeSerialized";
import { SightSeeingMissionType } from "@/backend/missions/missionSerialized";
import type { MissionSerialized, MissionType } from "@/backend/missions/missionSerialized";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import { generateFlyByMissions, generateTerminatorLandingMissions } from "./coreMissionProviders";
import { generateStationMissions } from "./generateStationMissions";
import { Mission } from "./mission";
import type {
    MissionBoardService,
    MissionDeserializationResult,
    MissionHistory,
    MissionRestorationService,
    MissionTypePresentationLookup,
} from "./mission";
import type { MissionProvider, RegisteredMissionProvider } from "./missionProvider";
import type { MissionTypeDescriptor } from "./missionTypes";
import { registerCoreMissionNodes } from "./nodes/coreMissionNodes";
import { MissionNodeRegistry } from "./nodes/missionNodeRegistry";
import type { MissionNodeRegistration } from "./nodes/missionNodeRegistry";

/**
 * Owns mission node registration, mission category presentation, and mission provider generation.
 */
export class MissionService implements MissionTypePresentationLookup, MissionRestorationService, MissionBoardService {
    private readonly nodeRegistry: MissionNodeRegistry;

    private readonly missionTypes = new Map<string, MissionTypeDescriptor>();

    private readonly providers = new Map<string, MissionProvider>();

    constructor() {
        this.nodeRegistry = new MissionNodeRegistry();
        registerCoreMissionNodes(this.nodeRegistry);
        this.registerType(SightSeeingMissionType.FLY_BY, {
            translationKey: "missions:sightseeing:flyBy",
        });
        this.registerType(SightSeeingMissionType.TERMINATOR_LANDING, {
            translationKey: "missions:sightseeing:terminatorLanding",
        });
        this.registerProvider("core.flyBy", generateFlyByMissions);
        this.registerProvider("core.terminatorLanding", generateTerminatorLandingMissions);
    }

    /**
     * @param type - Stable serialized mission node discriminator.
     * @param registration - Schema and typed deserializer for the node payload.
     */
    registerNodeType<TType extends string, TSchema extends z.ZodType<{ type: TType }>>(
        type: TType,
        registration: MissionNodeRegistration<TSchema>,
    ): void {
        this.nodeRegistry.registerNodeType(type, registration);
    }

    /**
     * @param type - Stable serialized mission node discriminator to remove.
     */
    unregisterNodeType(type: string): void {
        this.nodeRegistry.unregisterNodeType(type);
    }

    /**
     * @param type - Mission category identifier stored in saves and mission instances.
     * @param descriptor - Localized presentation metadata for the category.
     */
    registerType(type: MissionType, descriptor: MissionTypeDescriptor): void {
        if (this.missionTypes.has(type)) {
            throw new Error(`Mission type "${type}" is already registered`);
        }
        this.missionTypes.set(type, descriptor);
    }

    /**
     * @param type - Mission category identifier to remove.
     */
    unregisterType(type: MissionType): void {
        this.missionTypes.delete(type);
    }

    /**
     * @param id - Stable provider identifier used to isolate deterministic random streams.
     * @param provider - Module or core mission provider.
     */
    registerProvider(id: string, provider: MissionProvider): void {
        if (this.providers.has(id)) {
            throw new Error(`Mission provider "${id}" is already registered`);
        }
        this.providers.set(id, provider);
    }

    /**
     * Removes a previously registered mission provider.
     * @param id - Stable provider identifier.
     */
    unregisterProvider(id: string): void {
        this.providers.delete(id);
    }

    /**
     * @param serialized - Saved structural mission node data.
     * @param universeBackend - Universe lookup supplied to concrete node deserializers.
     * @returns The restored node or the reason it is unavailable.
     */
    deserializeNode(serialized: DeepReadonly<MissionNodeSerialized>, universeBackend: UniverseBackend) {
        return this.nodeRegistry.deserialize(serialized, universeBackend);
    }

    /**
     * @param serialized - Saved mission data.
     * @param universeBackend - Universe lookup for node targets.
     * @returns Either an executable mission or the unavailable reason preserving its saved payload.
     */
    deserializeMission(
        serialized: DeepReadonly<MissionSerialized>,
        universeBackend: UniverseBackend,
    ): MissionDeserializationResult {
        const nodeResult = this.nodeRegistry.deserialize(serialized.tree, universeBackend);
        if (nodeResult.type === "unavailable") {
            return {
                type: "unavailable",
                reason: nodeResult.reason,
                discriminator: nodeResult.discriminator,
                detail: nodeResult.detail,
            };
        }

        return {
            type: "available",
            mission: new Mission(nodeResult.node, serialized.reward, serialized.missionGiver, serialized.type),
        };
    }

    /**
     * Generates missions using all registered providers.
     * @param stationId - Station offering the missions.
     * @param universeBackend - Universe lookup for target objects.
     * @param player - Player whose accepted and completed missions are excluded.
     * @param timestampMillis - Timestamp in milliseconds used to select the hourly set.
     * @returns Available missions, or an error when the station system cannot be resolved.
     */
    generateMissions(
        stationId: DeepReadonly<UniverseObjectId>,
        universeBackend: UniverseBackend,
        player: MissionHistory,
        timestampMillis: number,
    ): Result<ReadonlyArray<Mission>, Error> {
        const registeredProviders: Array<RegisteredMissionProvider> = [...this.providers].map(([id, provider]) => ({
            id,
            provider,
        }));
        return generateStationMissions(stationId, universeBackend, player, timestampMillis, registeredProviders);
    }

    /**
     * @param type - Mission category identifier.
     * @param t - Translation function for player-facing text.
     * @returns Localized category label, or the identifier when no metadata is available.
     */
    getMissionTypeString(type: MissionType, t: TFunction): string {
        const descriptor = this.missionTypes.get(type);
        if (descriptor === undefined) {
            return type;
        }
        return t(descriptor.translationKey, { defaultValue: type });
    }
}
