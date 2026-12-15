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
import type { z } from "zod";

import type { MissionNodeSerialized } from "@/backend/missions/missionNodeSerialized";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { MissionNode } from "./missionNode";

export type MissionNodeUnavailableReason = "unknownType" | "invalidPayload" | "missingTarget";

/**
 * Non-executable result produced when a serialized node cannot be reconstructed.
 */
export class MissionNodeUnavailable {
    readonly type = "unavailable";

    readonly reason: MissionNodeUnavailableReason;

    readonly discriminator: string;

    readonly detail: string;

    /**
     * @param reason Why the node could not be reconstructed.
     * @param discriminator Serialized node discriminator.
     * @param detail Human-readable diagnostic retained for logs and tests.
     */
    constructor(reason: MissionNodeUnavailableReason, discriminator: string, detail: string) {
        this.reason = reason;
        this.discriminator = discriminator;
        this.detail = detail;
    }
}

export type MissionNodeDeserializationResult =
    | {
          readonly type: "node";
          readonly node: MissionNode;
      }
    | MissionNodeUnavailable;

export type MissionNodeDeserializationContext = {
    readonly universeBackend: UniverseBackend;
    /**
     * Recursively deserializes a child node through the same registry and context.
     * @param serialized Child node saved data.
     * @returns The restored child node or the reason it is unavailable.
     */
    deserializeNode(serialized: DeepReadonly<MissionNodeSerialized>): MissionNodeDeserializationResult;
};

export type MissionNodeDeserializerResult = MissionNode | null | MissionNodeUnavailable;

export type MissionNodeRegistration<TSchema extends z.ZodType = z.ZodType> = {
    readonly schema: TSchema;
    readonly deserialize: (
        data: z.infer<TSchema>,
        context: MissionNodeDeserializationContext,
    ) => MissionNodeDeserializerResult;
};

type ErasedMissionNodeRegistration = {
    readonly schema: z.ZodType;
    readonly deserialize: (data: unknown, context: MissionNodeDeserializationContext) => MissionNodeDeserializerResult;
};

/**
 * Associates stable serialized mission node discriminators with their validation
 * schema and typed reconstruction function.
 */
export class MissionNodeRegistry {
    private readonly registrations = new Map<string, ErasedMissionNodeRegistration>();

    /**
     * Registers a mission node discriminator. Duplicate discriminators are rejected.
     * @param type Stable discriminator stored in save files.
     * @param registration Schema and deserializer for the node payload.
     */
    registerNodeType<TType extends string, TSchema extends z.ZodType<{ type: TType }>>(
        type: TType,
        registration: MissionNodeRegistration<TSchema>,
    ): void {
        if (this.registrations.has(type)) {
            throw new Error(`Mission node type "${type}" is already registered`);
        }

        this.registrations.set(type, eraseRegistration(registration));
    }

    /**
     * Removes a node type registration.
     * @param type Stable discriminator to remove.
     */
    unregisterNodeType(type: string): void {
        this.registrations.delete(type);
    }

    /**
     * Deserializes a saved mission node tree recursively.
     * @param serialized - Saved structural node data.
     * @param universeBackend - Universe lookup supplied to concrete node deserializers.
     * @returns The restored node, or the reason it cannot be reconstructed.
     */
    deserialize(
        serialized: DeepReadonly<MissionNodeSerialized>,
        universeBackend: UniverseBackend,
    ): MissionNodeDeserializationResult {
        const context = this.createContext(universeBackend);
        return this.deserializeWithContext(serialized, context);
    }

    private createContext(universeBackend: UniverseBackend): MissionNodeDeserializationContext {
        const context: MissionNodeDeserializationContext = {
            universeBackend,
            deserializeNode: (serialized) => this.deserializeWithContext(serialized, context),
        };
        return context;
    }

    private deserializeWithContext(
        serialized: DeepReadonly<MissionNodeSerialized>,
        context: MissionNodeDeserializationContext,
    ): MissionNodeDeserializationResult {
        const discriminator = serialized.type;
        const registration = this.registrations.get(discriminator);
        if (registration === undefined) {
            return new MissionNodeUnavailable(
                "unknownType",
                discriminator,
                `No mission node type is registered for "${discriminator}"`,
            );
        }

        let result: MissionNodeDeserializerResult;
        try {
            const parsed = registration.schema.safeParse(serialized);
            if (!parsed.success) {
                return new MissionNodeUnavailable("invalidPayload", discriminator, parsed.error.message);
            }
            result = registration.deserialize(parsed.data, context);
        } catch (error) {
            return new MissionNodeUnavailable(
                "invalidPayload",
                discriminator,
                error instanceof Error ? error.message : String(error),
            );
        }

        if (result === null) {
            return new MissionNodeUnavailable(
                "missingTarget",
                discriminator,
                `Mission node "${discriminator}" target is no longer available`,
            );
        }

        if (result instanceof MissionNodeUnavailable) {
            return result;
        }

        return { type: "node", node: result };
    }
}

/**
 * Adapts a typed registration to the registry's erased representation.
 * @param registration Schema and typed deserializer being stored.
 * @returns An erased registration whose schema has already validated the payload before delegation.
 */
function eraseRegistration<TSchema extends z.ZodType>(
    registration: MissionNodeRegistration<TSchema>,
): ErasedMissionNodeRegistration {
    return {
        schema: registration.schema,
        deserialize: (data, context) => {
            // eslint-disable-next-line @typescript-eslint/consistent-type-assertions, @typescript-eslint/no-unsafe-type-assertion -- Generic-erasure boundary: the registered schema has already parsed and narrowed this payload before delegation.
            return registration.deserialize(data as z.infer<TSchema>, context);
        },
    };
}
