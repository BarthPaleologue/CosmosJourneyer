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

import type { ScannableObject } from "../universe/systemObject";
import type { AnySystemContentType, SystemEntity } from "./systemEntity";
import { eraseProcessor } from "./systemEntityProcessor";
import type { SystemEntityProcessor } from "./systemEntityProcessor";

export type SystemEntityDiscovery<T extends AnySystemContentType> = {
    /** Factor applied to the distance-based value of a new discovery. */
    valueMultiplier: number;
    getScannableObject: SystemEntityProcessor<T, void, ScannableObject>;
};

export class SystemEntityDiscoveryRegistry {
    private readonly discoveries = new Map<string, SystemEntityDiscovery<AnySystemContentType>>();

    register<T extends AnySystemContentType>(type: T, discovery: Readonly<SystemEntityDiscovery<T>>): void {
        if (this.discoveries.has(type)) {
            console.warn(`SystemEntity discovery overridden for "${type}"`);
        }

        this.discoveries.set(type, {
            valueMultiplier: discovery.valueMultiplier,
            getScannableObject: eraseProcessor(type, discovery.getScannableObject),
        });
    }

    getScannableObject(entity: SystemEntity): ScannableObject | null {
        return this.discoveries.get(entity.model.content.type)?.getScannableObject(entity) ?? null;
    }

    getMultiplier(type: string): number | undefined {
        return this.discoveries.get(type)?.valueMultiplier;
    }

    dispose(): void {
        this.discoveries.clear();
    }
}
