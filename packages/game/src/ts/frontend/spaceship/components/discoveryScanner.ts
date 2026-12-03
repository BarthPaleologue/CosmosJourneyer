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

import { Vector3 } from "@babylonjs/core/Maths/math.vector";

import { getDiscoveryScannerSpec } from "@/backend/spaceship/serializedComponents/discoveryScanner";
import type { SerializedDiscoveryScanner } from "@/backend/spaceship/serializedComponents/discoveryScanner";

import type { CelestialBody } from "@/frontend/universe/architecture/orbitalObject";
import type { ScannableObject } from "@/frontend/universe/systemObject";

export class DiscoveryScanner {
    readonly type;
    readonly relativeRange: number;

    readonly size: number;
    readonly quality: number;

    constructor(serializedDiscoveryScanner: SerializedDiscoveryScanner) {
        this.type = serializedDiscoveryScanner.type;
        this.size = serializedDiscoveryScanner.size;
        this.quality = serializedDiscoveryScanner.quality;

        const spec = getDiscoveryScannerSpec(serializedDiscoveryScanner);

        this.relativeRange = spec.relativeRange;
    }

    serialize(): { type: "discoveryScanner"; size: number; quality: number } {
        return {
            type: this.type,
            size: this.size,
            quality: this.quality,
        };
    }
}

/**
 * @param body Celestial body whose scan range depends on its physical category.
 * @returns Discovery geometry and scanner range for the body.
 */
export function toScannableObject(body: CelestialBody): ScannableObject {
    return {
        id: body.model.id,
        name: body.model.name,
        getTransform: () => body.getTransform(),
        getBoundingRadius: () => body.getBoundingRadius(),
        scanRangeMultiplier: body.type === "neutronStar" ? 70_000 : body.type === "blackHole" ? 20 : 1,
    };
}

/**
 * @param scanner Scanner specification that determines relative range.
 * @param playerPosition Player's world-space position.
 * @param object Body or module entity exposing discovery geometry.
 * @returns Whether the object is close enough to scan.
 */
export function isScannerInRange(scanner: DiscoveryScanner, playerPosition: Vector3, object: ScannableObject): boolean {
    const totalMultiplier = object.scanRangeMultiplier * scanner.relativeRange;
    const distance2 = Vector3.DistanceSquared(playerPosition, object.getTransform().getAbsolutePosition());
    return distance2 < (object.getBoundingRadius() * totalMultiplier) ** 2;
}
