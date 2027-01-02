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
import type { StarSystemCoordinates } from "@cosmos-journeyer/universe-model";

import type { SystemEntityModelGenerator } from "@/backend/systemEntity/systemEntityBackend";
import type { SystemEntityModel } from "@/backend/systemEntity/systemEntityModel";

import type { WarpInfluence } from "@/frontend/spaceship/components/warpInfluence";
import type { AnySystemContentType, SystemContentFactoryOf } from "@/frontend/systemEntity/systemEntity";
import type { SystemEntityProcessor } from "@/frontend/systemEntity/systemEntityProcessor";
import type { SystemEntityUpdateContext } from "@/frontend/systemEntity/systemEntityProcessors";
import type { GravitySource } from "@/frontend/universe/gravitySystem";
import type { SpatialGeometry, ScannableObject } from "@/frontend/universe/systemObject";

import type { RingVolume } from "@/utils/ringVolume";

export interface SystemEntitiesExtensionPoint {
    registerAuthored(coordinates: StarSystemCoordinates, models: Iterable<DeepReadonly<SystemEntityModel>>): void;

    registerProcedural(factory: SystemEntityModelGenerator): void;

    registerContentFactory<T extends AnySystemContentType>(type: T, factory: SystemContentFactoryOf<T>): void;

    registerSpatialGeometry<T extends AnySystemContentType>(
        type: T,
        getGeometry: SystemEntityProcessor<T, void, SpatialGeometry>,
    ): void;

    registerGravitySource<T extends AnySystemContentType>(
        type: T,
        getSource: SystemEntityProcessor<T, void, GravitySource | null>,
    ): void;

    registerDiscovery<T extends AnySystemContentType>(
        type: T,
        getObject: SystemEntityProcessor<T, void, ScannableObject>,
    ): void;

    registerUpdate<T extends AnySystemContentType>(
        type: T,
        update: SystemEntityProcessor<T, SystemEntityUpdateContext, void>,
    ): void;

    registerWarpInfluence<T extends AnySystemContentType>(
        type: T,
        getInfluences: SystemEntityProcessor<T, void, Array<WarpInfluence>>,
    ): void;

    registerRingVolume<T extends AnySystemContentType>(
        type: T,
        getVolumes: SystemEntityProcessor<T, void, Array<RingVolume>>,
    ): void;
}
