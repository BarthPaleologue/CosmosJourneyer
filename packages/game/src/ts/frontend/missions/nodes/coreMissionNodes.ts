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

import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import { MissionFlyByNodeSerializedSchema } from "@/backend/missions/missionFlyByNodeSerialized";
import {
    MissionAndNodeSerializedSchema,
    MissionOrNodeSerializedSchema,
    MissionSequenceNodeSerializedSchema,
    MissionXorNodeSerializedSchema,
} from "@/backend/missions/missionNodeSerialized";
import type { MissionNodeSerialized } from "@/backend/missions/missionNodeSerialized";
import { MissionTerminatorLandingNodeSerializedSchema } from "@/backend/missions/missionTerminatorLandingNodeSerialized";

import { MissionFlyByNode } from "./actions/sightseeing/missionFlyByNode";
import { MissionTerminatorLandingNode } from "./actions/sightseeing/missionTerminatorLandingNode";
import { MissionAndNode } from "./logic/missionAndNode";
import { MissionOrNode } from "./logic/missionOrNode";
import { MissionSequenceNode } from "./logic/missionSequenceNode";
import { MissionXorNode } from "./logic/missionXorNode";
import type { MissionNode } from "./missionNode";
import type {
    MissionNodeDeserializationContext,
    MissionNodeRegistry,
    MissionNodeUnavailable,
} from "./missionNodeRegistry";

/**
 * Restores a list of child nodes or propagates the first unavailable child.
 * @param children Serialized child nodes.
 * @param context Deserialization context shared by the tree.
 * @returns Restored child nodes, or an unavailable result preserving the failure.
 */
function deserializeChildren(
    children: ReadonlyArray<DeepReadonly<MissionNodeSerialized>>,
    context: MissionNodeDeserializationContext,
): Array<MissionNode> | MissionNodeUnavailable {
    const restored: Array<MissionNode> = [];
    for (const child of children) {
        const result = context.deserializeNode(child);
        if (result.type !== "node") {
            return result;
        }
        restored.push(result.node);
    }
    return restored;
}

/**
 * Registers mission node types owned by the core mission system.
 * @param registry Registry that owns mission node reconstruction.
 */
export function registerCoreMissionNodes(registry: MissionNodeRegistry): void {
    registry.registerNodeType("and", {
        schema: MissionAndNodeSerializedSchema,
        deserialize: (data, context) => {
            const children = deserializeChildren(data.children, context);
            return Array.isArray(children) ? new MissionAndNode(children) : children;
        },
    });

    registry.registerNodeType("or", {
        schema: MissionOrNodeSerializedSchema,
        deserialize: (data, context) => {
            const children = deserializeChildren(data.children, context);
            return Array.isArray(children) ? new MissionOrNode(children) : children;
        },
    });

    registry.registerNodeType("xor", {
        schema: MissionXorNodeSerializedSchema,
        deserialize: (data, context) => {
            const children = deserializeChildren(data.children, context);
            return Array.isArray(children) ? new MissionXorNode(children) : children;
        },
    });

    registry.registerNodeType("sequence", {
        schema: MissionSequenceNodeSerializedSchema,
        deserialize: (data, context) => {
            const children = deserializeChildren(data.children, context);
            if (!Array.isArray(children)) {
                return children;
            }
            const sequence = new MissionSequenceNode(children);
            sequence.setActiveChildIndex(data.activeChildIndex);
            return sequence;
        },
    });

    registry.registerNodeType("fly_by", {
        schema: MissionFlyByNodeSerializedSchema,
        deserialize: (data, context) => {
            if (context.universeBackend.getObjectModel(data.objectId) === null) {
                return null;
            }
            const node = new MissionFlyByNode(data.objectId);
            node.setState(data.state);
            return node;
        },
    });

    registry.registerNodeType("terminator_landing", {
        schema: MissionTerminatorLandingNodeSerializedSchema,
        deserialize: (data, context) => {
            if (context.universeBackend.getObjectModel(data.objectId) === null) {
                return null;
            }
            const node = new MissionTerminatorLandingNode(data.objectId);
            node.setState(data.state);
            return node;
        },
    });
}
