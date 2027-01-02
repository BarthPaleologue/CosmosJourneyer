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

import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { LightYears } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";

import type { StarSystemContentModel, UniverseBackend } from "@/backend/universe/universeBackend";

import type { Mission } from "./mission";

/**
 * Data available to mission providers when proposing offers for a candidate system.
 */
export type MissionGenerationContext = {
    /** Station offering the generated missions. */
    readonly missionGiver: UniverseObjectId;
    /** Model-only target system content, without requiring the system to be loaded. */
    readonly targetSystem: DeepReadonly<StarSystemContentModel>;
    /** Universe lookup for resolving models and galactic positions. */
    readonly universeBackend: UniverseBackend;
    /** Distance from the mission giver in light-years; zero for the mission giver's system. */
    readonly distance: LightYears;
    /** Wrapped galactic position of the target system in light-years. */
    readonly systemPosition: Readonly<Vector3>;
    /**
     * Deterministic random stream isolated to this provider and target system.
     * @param step Stream sample index.
     * @returns The deterministic sample in [0, 1).
     */
    readonly rng: (step: number) => number;
};

export type MissionProvider = (context: MissionGenerationContext) => ReadonlyArray<Mission>;

export type RegisteredMissionProvider = {
    readonly id: string;
    readonly provider: MissionProvider;
};
