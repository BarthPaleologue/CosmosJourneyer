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

import { z } from "zod";

/**
 * Structural representation shared by every serialized mission node.
 *
 * The `type` field is the registry discriminator. Concrete payload fields are
 * intentionally left open so modules can register their own node types without
 * changing core serialization. Registered node schemas validate their own payload
 * during mission restoration.
 */
export type MissionNodeSerialized = {
    type: string;
    [key: string]: unknown;
};

/**
 * @param type - Legacy numeric node tag or current string discriminator.
 * @returns Current discriminator for known tags; unknown values pass through for schema validation.
 */
function preprocessLegacyMissionNodeType(type: unknown): unknown {
    if (typeof type !== "number") {
        return type;
    }

    switch (type) {
        case 0:
            return "fly_by";
        case 1:
            return "terminator_landing";
        case 2:
            return "asteroid_field";
        case 1000:
            return "and";
        case 1001:
            return "or";
        case 1002:
            return "xor";
        case 1003:
            return "sequence";
        default:
            return type;
    }
}

const recordSchema = z.record(z.string(), z.unknown());

/**
 * @param node - Candidate node value read from a legacy mission document.
 * @returns Updated node value, preserving non-object and unrecognized values unchanged.
 */
function preprocessLegacyMissionNode(node: unknown): unknown {
    const parsed = recordSchema.safeParse(node);
    if (!parsed.success) {
        return node;
    }

    const candidate = parsed.data;
    const normalizedType = preprocessLegacyMissionNodeType(candidate["type"]);
    const isLogicalNode =
        normalizedType === "and" ||
        normalizedType === "or" ||
        normalizedType === "xor" ||
        normalizedType === "sequence";

    if (!isLogicalNode || !Array.isArray(candidate["children"])) {
        if (normalizedType === candidate["type"]) {
            return node;
        }
        return {
            ...candidate,
            type: normalizedType,
        };
    }

    return {
        ...candidate,
        type: normalizedType,
        children: candidate["children"].map((child) => preprocessLegacyMissionNode(child)),
    };
}

export type MissionAndNodeSerialized = {
    type: "and";
    children: Array<MissionNodeSerialized>;
};

export type MissionOrNodeSerialized = {
    type: "or";
    children: Array<MissionNodeSerialized>;
};

export type MissionXorNodeSerialized = {
    type: "xor";
    children: Array<MissionNodeSerialized>;
};

export type MissionSequenceNodeSerialized = {
    type: "sequence";
    activeChildIndex: number;
    children: Array<MissionNodeSerialized>;
};

const missionNodeRecordSchema = z.looseObject({
    type: z.string(),
});

/**
 * Structural mission node validation.
 *
 * Unknown fields are preserved by the loose object schema and nested legacy
 * numeric discriminators are normalized before validation.
 */
export const MissionNodeSerializedSchema: z.ZodType<MissionNodeSerialized> = z.preprocess(
    (value) => preprocessLegacyMissionNode(value),
    missionNodeRecordSchema,
);

export const MissionOrNodeSerializedSchema = z.looseObject({
    type: z.literal("or"),
    children: z.lazy(() => z.array(MissionNodeSerializedSchema)),
});

export const MissionAndNodeSerializedSchema = z.looseObject({
    type: z.literal("and"),
    children: z.lazy(() => z.array(MissionNodeSerializedSchema)),
});

export const MissionXorNodeSerializedSchema = z.looseObject({
    type: z.literal("xor"),
    children: z.lazy(() => z.array(MissionNodeSerializedSchema)),
});

export const MissionSequenceNodeSerializedSchema = z.looseObject({
    type: z.literal("sequence"),
    activeChildIndex: z.number(),
    children: z.lazy(() => z.array(MissionNodeSerializedSchema)),
});
