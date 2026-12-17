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

import { StarSystemCoordinatesSchema, starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import type { StarSystemCoordinates, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";
import { z } from "zod";

import type { UniverseBackend } from "@/backend/universe/universeBackend";

import { Mission } from "@/frontend/missions/mission";
import type { MissionContext } from "@/frontend/missions/missionContext";
import type { MissionGenerationContext } from "@/frontend/missions/missionProvider";
import type { MissionNode } from "@/frontend/missions/nodes/missionNode";
import type { MissionNodeBase } from "@/frontend/missions/nodes/missionNodeBase";

import type { GameModule } from "@/modules/gameModule";

export const ArchitectureProofModuleId = "architecture-proof";
export const ArchitectureProofMissionType = "architectureProof";
export const ArchitectureProofNodeType = "architecture_proof";

export const ArchitectureProofNodeSerializedSchema = z.object({
    type: z.literal(ArchitectureProofNodeType),
    system: StarSystemCoordinatesSchema,
    done: z.boolean().default(false),
    note: z.string().default("proof"),
});

export type ArchitectureProofNodeSerialized = z.infer<typeof ArchitectureProofNodeSerializedSchema>;

type ArchitectureProofContext = {
    readonly currentSystem: {
        readonly model: { readonly coordinates: StarSystemCoordinates };
    };
};

/**
 * Test-only mission node proving that module-defined nodes compose with core logic.
 */
export class ArchitectureProofNode implements MissionNodeBase<ArchitectureProofNodeSerialized> {
    private readonly targetSystem: StarSystemCoordinates;

    private readonly note: string;

    private done: boolean;

    constructor(targetSystem: StarSystemCoordinates, note: string, done: boolean) {
        this.targetSystem = structuredClone(targetSystem);
        this.note = note;
        this.done = done;
    }

    isCompleted(): boolean {
        return this.done;
    }

    updateState(context: ArchitectureProofContext): void {
        if (!this.done && starSystemCoordinatesEquals(context.currentSystem.model.coordinates, this.targetSystem)) {
            this.done = true;
        }
    }

    equals(other: MissionNode): boolean {
        return (
            other instanceof ArchitectureProofNode &&
            starSystemCoordinatesEquals(this.targetSystem, other.targetSystem) &&
            this.note === other.note
        );
    }

    describe(_originSystemCoordinates: StarSystemCoordinates, _universeBackend: UniverseBackend, t: TFunction): string {
        return t(`module/${ArchitectureProofModuleId}:describe`, {
            defaultValue: `Architecture proof in ${this.note}`,
            note: this.note,
        });
    }

    describeNextTask(
        _context: MissionContext,
        _keyboardLayout: Map<string, string>,
        _universeBackend: UniverseBackend,
        t: TFunction,
    ): string {
        return t(`module/${ArchitectureProofModuleId}:nextTask`);
    }

    getTargetSystems(): Array<StarSystemCoordinates> {
        return [this.targetSystem];
    }

    getGuidanceTargetObjectIds(): Array<UniverseObjectId> {
        return [];
    }

    serialize(): ArchitectureProofNodeSerialized {
        return {
            type: ArchitectureProofNodeType,
            system: this.targetSystem,
            done: this.done,
            note: this.note,
        };
    }
}

/**
 * Test-only module contributing a custom node, mission category, and provider.
 */
export const ArchitectureProofModule: GameModule = {
    id: ArchitectureProofModuleId,
    setup: (api) => {
        api.i18n.registerLocales(ArchitectureProofModuleId, {
            "en-US": {
                category: "Architecture proof",
                describe: "Architecture proof {{note}}",
                nextTask: "Complete the architecture proof mission",
            },
            "fr-FR": {
                category: "Preuve d'architecture",
                describe: "Preuve d'architecture {{note}}",
                nextTask: "Terminez la mission de preuve d'architecture",
            },
        });

        api.missions.registerNodeType(ArchitectureProofNodeType, {
            schema: ArchitectureProofNodeSerializedSchema,
            deserialize: (data) => new ArchitectureProofNode(data.system, data.note, data.done),
        });
        api.missions.registerType(ArchitectureProofMissionType, {
            translationKey: `module/${ArchitectureProofModuleId}:category`,
        });
        api.missions.registerProvider("architectureProof", (context: MissionGenerationContext) => {
            if (
                !starSystemCoordinatesEquals(
                    context.targetSystem.system.coordinates,
                    context.missionGiver.systemCoordinates,
                )
            ) {
                return [];
            }

            const tree = new ArchitectureProofNode(context.targetSystem.system.coordinates, "proof", false);
            const mission = new Mission(tree, 4321, context.missionGiver, ArchitectureProofMissionType);
            return [mission];
        });
    },
};
