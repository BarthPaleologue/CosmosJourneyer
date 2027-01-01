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

import { assertUnreachable } from "@cosmos-journeyer/typescript";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import type { MissionNodeSerialized } from "@/backend/missions/missionNodeSerialized";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import { MissionAsteroidFieldNode } from "./actions/sightseeing/missionAsteroidFieldNode";
import { MissionFlyByNode } from "./actions/sightseeing/missionFlyByNode";
import { MissionTerminatorLandingNode } from "./actions/sightseeing/missionTerminatorLandingNode";
import { MissionAndNode } from "./logic/missionAndNode";
import { MissionOrNode } from "./logic/missionOrNode";
import { MissionSequenceNode } from "./logic/missionSequenceNode";
import { MissionXorNode } from "./logic/missionXorNode";
import type { MissionNode } from "./missionNode";

/**
 * @param serialized Saved mission-node state.
 * @param universeBackend Universe lookup for targets.
 * @returns The entire tree, or null if any target is unavailable.
 */
export function deserializeMissionNode(
    serialized: DeepReadonly<MissionNodeSerialized>,
    universeBackend: UniverseBackend,
): MissionNode | null {
    if (serialized.type === "asteroid_field") {
        const node = MissionAsteroidFieldNode.New(serialized.objectId, universeBackend);
        node?.setState(serialized.state);
        return node;
    }

    if (serialized.type === "fly_by") {
        if (universeBackend.getObjectModel(serialized.objectId) === null) {
            return null;
        }
        const node = new MissionFlyByNode(serialized.objectId);
        node.setState(serialized.state);
        return node;
    }

    if (serialized.type === "terminator_landing") {
        if (universeBackend.getObjectModel(serialized.objectId)?.type !== "orbitalObject") {
            return null;
        }
        const node = new MissionTerminatorLandingNode(serialized.objectId);
        node.setState(serialized.state);
        return node;
    }

    // Removing a child would change the objectives and could shift the saved sequence index.
    const children: Array<MissionNode> = [];
    for (const child of serialized.children) {
        const node = deserializeMissionNode(child, universeBackend);
        if (node === null) {
            return null;
        }
        children.push(node);
    }

    switch (serialized.type) {
        case "and":
            return new MissionAndNode(children);
        case "or":
            return new MissionOrNode(children);
        case "xor":
            return new MissionXorNode(children);
        case "sequence": {
            const sequence = new MissionSequenceNode(children);
            sequence.setActiveChildIndex(serialized.activeChildIndex);
            return sequence;
        }
        default:
            return assertUnreachable(serialized);
    }
}
