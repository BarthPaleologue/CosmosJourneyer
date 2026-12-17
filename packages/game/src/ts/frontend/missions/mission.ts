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

import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import type { StarSystemCoordinates, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import type { MissionSerialized, MissionType } from "@/backend/missions/missionSerialized";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { MissionContext } from "./missionContext";
import type { MissionNode } from "./nodes/missionNode";
import type { MissionNodeUnavailableReason } from "./nodes/missionNodeRegistry";

/**
 * Resolves localized presentation metadata for mission categories.
 */
export interface MissionTypePresentationLookup {
    /**
     * @param type Registered mission category identifier.
     * @param t Translation function for player-facing text.
     * @returns Localized category label, or a safe fallback for unavailable categories.
     */
    getMissionTypeString(type: MissionType, t: TFunction): string;
}

export type MissionDeserializationResult =
    | {
          readonly type: "available";
          readonly mission: Mission;
      }
    | {
          readonly type: "unavailable";
          readonly reason: MissionNodeUnavailableReason;
          readonly discriminator: string;
          readonly detail: string;
      };

/** Mission history consulted by mission generation for duplicate filtering. */
export type MissionHistory = {
    readonly currentMissions: ReadonlyArray<Mission>;
    readonly completedMissions: ReadonlyArray<Mission>;
};

/** Consumer contract for mission reconstruction and category presentation. */
export interface MissionRestorationService extends MissionTypePresentationLookup {
    /**
     * @param serialized Saved mission data.
     * @param universeBackend Universe lookup for node targets.
     * @returns Either an executable mission or the unavailable reason preserving its saved payload.
     */
    deserializeMission(
        serialized: DeepReadonly<MissionSerialized>,
        universeBackend: UniverseBackend,
    ): MissionDeserializationResult;
}

/** Consumer contract for station mission board generation and category presentation. */
export interface MissionBoardService extends MissionTypePresentationLookup {
    /**
     * @param stationId Station offering the missions.
     * @param universeBackend Universe lookup for target objects.
     * @param player Player whose accepted and completed missions are excluded.
     * @param timestampMillis Timestamp in milliseconds used to select the hourly set.
     * @returns Available missions, or an error when the station system cannot be resolved.
     */
    generateMissions(
        stationId: DeepReadonly<UniverseObjectId>,
        universeBackend: UniverseBackend,
        player: MissionHistory,
        timestampMillis: number,
    ): Result<ReadonlyArray<Mission>, Error>;
}

/**
 * Mission with a task tree, reward, issuing station, and display category.
 */
export class Mission {
    readonly tree: MissionNode;

    readonly reward: number;

    readonly missionGiver: UniverseObjectId;

    readonly missionType: MissionType;

    /**
     * @param tree - Tasks required to complete the mission.
     * @param reward - Completion reward.
     * @param missionGiver - Station offering the mission.
     * @param missionType - Category used for localized display.
     */
    constructor(tree: MissionNode, reward: number, missionGiver: UniverseObjectId, missionType: MissionType) {
        this.tree = tree;
        this.reward = reward;
        this.missionGiver = missionGiver;
        this.missionType = missionType;
    }

    /**
     * @param context - Current mission state and player location.
     * @param keyboardLayout - Keyboard code-to-label map.
     * @param universeBackend - Universe lookup for target objects.
     * @param t - Translation function for player-facing text.
     * @returns The localized next task instruction.
     */
    describeNextTask(
        context: MissionContext,
        keyboardLayout: Map<string, string>,
        universeBackend: UniverseBackend,
        t: TFunction,
    ): string {
        return this.tree.describeNextTask(context, keyboardLayout, universeBackend, t);
    }

    /**
     * @param other - Mission whose task tree is compared.
     * @returns Whether both missions have the same task tree.
     */
    equals(other: Mission): boolean {
        return this.tree.equals(other.tree);
    }

    /**
     * @returns The mission completion reward.
     */
    getReward(): number {
        return this.reward;
    }

    /**
     * @returns Systems the player still needs to visit.
     */
    getTargetSystems(): Array<StarSystemCoordinates> {
        return this.tree.getTargetSystems();
    }

    /**
     * @returns Objects that should guide the player in the current system.
     */
    getGuidanceTargetObjectIds(): Array<UniverseObjectId> {
        return this.tree.getGuidanceTargetObjectIds();
    }

    /**
     * @param t - Translation function for player-facing text.
     * @param missionTypes - Presentation metadata lookup owned by the mission service.
     * @returns The localized mission category, or a safe fallback when the category is unavailable.
     */
    getTypeString(t: TFunction, missionTypes: MissionTypePresentationLookup): string {
        return missionTypes.getMissionTypeString(this.missionType, t);
    }

    /**
     * Localizes the task tree relative to the system that issued the mission.
     * @param universeBackend - Universe lookup for target objects.
     * @param t - Translation function for player-facing text.
     * @returns The localized mission description.
     */
    describe(universeBackend: UniverseBackend, t: TFunction): string {
        return this.tree.describe(this.missionGiver.systemCoordinates, universeBackend, t);
    }

    /**
     * @returns Whether the task tree has been completed.
     */
    isCompleted(): boolean {
        return this.tree.isCompleted();
    }

    /**
     * @returns Serialized mission data for save files.
     */
    serialize(): MissionSerialized {
        return {
            missionGiver: this.missionGiver,
            tree: this.tree.serialize(),
            reward: this.reward,
            type: this.missionType,
        };
    }

    /**
     * Updates unfinished tasks from the current mission context.
     * @param context - Current mission state and player location.
     */
    update(context: MissionContext): void {
        if (this.isCompleted()) {
            return;
        }
        this.tree.updateState(context);
    }
}
