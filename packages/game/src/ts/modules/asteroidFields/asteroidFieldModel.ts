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

import { meters } from "@cosmos-journeyer/physics";
import type { Meters } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { StarSystemModel } from "@cosmos-journeyer/universe-model";
import { z } from "zod";

import type {
    InFramePlacementModel,
    SystemContentModel,
    SystemEntityModel,
    SystemEntityPlacementModel,
} from "@/backend/systemEntity/systemEntityModel";

export const AsteroidFieldModelSchema = z.object({
    type: z.literal("asteroidField"),
    /** Seed inherited from the ring-bearing body so existing distributions remain stable. */
    seed: z.number(),
    innerRadius: z.number().transform((value) => meters(value)),
    outerRadius: z.number().transform((value) => meters(value)),
});

export type AsteroidFieldModel = z.infer<typeof AsteroidFieldModelSchema>;

export type AsteroidFieldEntityModel = SystemEntityModel<AsteroidFieldModel, InFramePlacementModel>;

/**
 * @param bodyId Identifier of the ring-bearing orbital body.
 * @returns Stable entity identifier for its asteroid field.
 */
export function getAsteroidFieldEntityId(bodyId: string): string {
    return `asteroidField:${bodyId}`;
}

/**
 * @param content Candidate system-content model.
 * @returns Parsed asteroid field content, or null when the model is another content type or malformed.
 */
export function parseAsteroidFieldModel(content: DeepReadonly<SystemContentModel>): AsteroidFieldModel | null {
    const parsed = AsteroidFieldModelSchema.safeParse(content);
    return parsed.success ? parsed.data : null;
}

type AsteroidFieldEntityLookup = {
    readonly id: string;
    readonly content: DeepReadonly<SystemContentModel>;
    readonly placement: DeepReadonly<SystemEntityPlacementModel>;
};

/**
 * @param entities Candidate system entities.
 * @param bodyId Identifier of the ring-bearing orbital body.
 * @returns The asteroid field entity and parsed content attached to that body, or null when absent.
 */
export function findAsteroidFieldEntityForBody<T extends AsteroidFieldEntityLookup>(
    entities: ReadonlyArray<T>,
    bodyId: string,
): { readonly entity: T; readonly content: AsteroidFieldModel } | null {
    const entity = entities.find((candidate) => candidate.id === getAsteroidFieldEntityId(bodyId));
    if (entity === undefined || entity.placement.type !== "inFrame" || entity.placement.parentId !== bodyId) {
        return null;
    }

    const content = parseAsteroidFieldModel(entity.content);
    if (content === null) {
        return null;
    }
    return { entity, content };
}

/**
 * Generates one asteroid field entity model in the local frame of each eligible ring-bearing body.
 * @param system System whose bodies may host asteroid fields.
 * @returns Deterministic asteroid field models for stars, neutron stars, gas planets, and telluric planets with rings.
 */
export function generateAsteroidFieldModels(system: DeepReadonly<StarSystemModel>): Array<AsteroidFieldEntityModel> {
    const models: Array<AsteroidFieldEntityModel> = [];

    for (const stellarObject of system.stellarObjects) {
        if (stellarObject.type !== "star" && stellarObject.type !== "neutronStar") {
            continue;
        }
        if (stellarObject.rings === null) {
            continue;
        }
        models.push(
            createAsteroidFieldModel(
                stellarObject.id,
                stellarObject.name,
                stellarObject.seed,
                stellarObject.rings.innerRadius,
                stellarObject.rings.outerRadius,
            ),
        );
    }

    for (const planet of system.planets) {
        if (planet.rings === null) {
            continue;
        }
        models.push(
            createAsteroidFieldModel(
                planet.id,
                planet.name,
                planet.seed,
                planet.rings.innerRadius,
                planet.rings.outerRadius,
            ),
        );
    }

    return models;
}

/**
 * @param bodyId Ring-bearing orbital body identifier.
 * @param bodyName Ring-bearing orbital body display name.
 * @param seed Body seed used for deterministic asteroid placement.
 * @param innerRadius Inner ring radius.
 * @param outerRadius Outer ring radius.
 * @returns An in-frame asteroid field entity model inheriting the body's seed and ring radii.
 */
function createAsteroidFieldModel(
    bodyId: string,
    bodyName: string,
    seed: number,
    innerRadius: Meters,
    outerRadius: Meters,
): AsteroidFieldEntityModel {
    return {
        id: getAsteroidFieldEntityId(bodyId),
        name: bodyName,
        content: {
            type: "asteroidField",
            seed,
            innerRadius,
            outerRadius,
        },
        placement: {
            type: "inFrame",
            parentId: bodyId,
        },
    };
}
