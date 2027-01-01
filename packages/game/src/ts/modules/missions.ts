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

import type { LightYears } from "@cosmos-journeyer/physics";
import type { IndexedRng } from "@cosmos-journeyer/random";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";

import type { SystemEntityPlacementModel } from "@/backend/systemEntity/systemEntityModel";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { Mission } from "@/frontend/missions/mission";
import type { AnySystemContentType } from "@/frontend/systemEntity/systemEntity";

export type EntityMissionContext = {
    stationId: DeepReadonly<UniverseObjectId>;
    targetId: DeepReadonly<UniverseObjectId>;
    placement: DeepReadonly<SystemEntityPlacementModel>;
    distance: LightYears;
    /** Random source for this station, hour and target, independent of entity order. */
    rng: IndexedRng;
    universeBackend: UniverseBackend;
};

export type EntityMissionGenerator = (context: Readonly<EntityMissionContext>) => ReadonlyArray<Mission>;

export type MissionsExtensionPoint = {
    systemEntities: {
        register(type: AnySystemContentType, generate: EntityMissionGenerator): void;
    };
};
