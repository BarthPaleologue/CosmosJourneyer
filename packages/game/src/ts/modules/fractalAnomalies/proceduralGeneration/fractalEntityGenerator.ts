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

import { degreesToRadians, kilograms, meters, radians, seconds } from "@cosmos-journeyer/physics";
import { getRngFromSeed, normalRandom, randRange, wheelOfFortune } from "@cosmos-journeyer/random";
import type { IndexedRng } from "@cosmos-journeyer/random";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import { GenerationSteps, SeedHalfRange } from "@cosmos-journeyer/universe-generation";
import { createOrbitalObjectId } from "@cosmos-journeyer/universe-model";
import type { OrbitalObjectId, StarSystemModel } from "@cosmos-journeyer/universe-model";

import type { InOrbitPlacementModel, SystemEntityModel } from "@/backend/systemEntity/systemEntityModel";

import { fractalContentGenerators } from "./fractalContentGenerators";
import type { FractalContentModel } from "./fractalContentGenerators";

const AnomalyStep = 666;
const FractalMass = kilograms(1e20);
const WeightedFractalGenerators = Array.from(fractalContentGenerators.values(), (generate) => [generate, 1] as const);

export type FractalAnomalyModel = SystemEntityModel<FractalContentModel, InOrbitPlacementModel>;

/**
 * @param model Entity model from a star system.
 * @returns The entity's orbital placement if it belongs to a fractal anomaly.
 */
export function getFractalAnomalyPlacement(
    model: DeepReadonly<SystemEntityModel>,
): DeepReadonly<InOrbitPlacementModel> | null {
    if (model.placement.type !== "inOrbit" || !fractalContentGenerators.has(model.content.type)) {
        return null;
    }
    return model.placement;
}

/**
 * @param systemName Name of the system receiving the anomaly.
 * @param stellarObjects Stellar bodies of the system receiving the anomaly.
 * @param systemRng Random source owned by the anomaly module for this system.
 * @returns The anomaly selected for this system, if any.
 */
export function generateFractalAnomalies(
    systemName: string,
    stellarObjects: DeepReadonly<StarSystemModel["stellarObjects"]>,
    systemRng: IndexedRng,
): Array<FractalAnomalyModel> {
    // The original generator used the same draw for occurrence, variant and seed of the only anomaly.
    const draw = systemRng(AnomalyStep);
    const hasAnomaly = wheelOfFortune(
        [
            [false, 0.96],
            [true, 0.04],
        ],
        draw,
    );
    if (!hasAnomaly) {
        return [];
    }

    const generateContent = wheelOfFortune(WeightedFractalGenerators, draw);
    const seed = (draw - 0.5) * 2 * SeedHalfRange;
    const content = generateContent(seed);
    const parentIds = stellarObjects.map(({ id }) => id);

    return [
        {
            id: createOrbitalObjectId(parentIds, content.type, 0),
            name: `${systemName} Ω`,
            content,
            placement: generateFractalPlacement(getRngFromSeed(seed), [stellarObjects[0].id]),
        },
    ];
}

/**
 * @param rng Random source seeded for this fractal.
 * @param parentIds IDs of the bodies the fractal orbits.
 * @returns The generated orbit and orientation of the fractal.
 */
export function generateFractalPlacement(
    rng: IndexedRng,
    parentIds: ReadonlyArray<OrbitalObjectId>,
): InOrbitPlacementModel {
    const orbitStep = GenerationSteps.ORBIT;
    return {
        type: "inOrbit",
        mass: FractalMass,
        orbit: {
            parentIds: [...parentIds],
            semiMajorAxis: meters(rng(orbitStep) * 15e9),
            // Preserve the effective upper bound used by the original clamp call.
            p: Math.min(3, normalRandom(1, 0.3, rng, orbitStep + 80)),
            plane: {
                inclination: degreesToRadians(normalRandom(90, 20, rng, orbitStep + 160)),
                longitudeOfAscendingNode: radians(randRange(0, 2 * Math.PI, rng, orbitStep + 320)),
            },
            eccentricity: randRange(0.1, 0.9, rng, orbitStep + 240),
            argumentOfPeriapsis: radians(randRange(0, 2 * Math.PI, rng, orbitStep + 400)),
            initialMeanAnomaly: radians(randRange(0, 2 * Math.PI, rng, orbitStep + 480)),
        },
        attitude: {
            spin: {
                siderealPeriod: seconds(0),
                axialTilt: radians(normalRandom(0, 0.4, rng, GenerationSteps.AXIAL_TILT)),
                axisAzimuth: radians(0),
                initialRotationAngle: radians(0),
            },
            localFrameOrientation: { yaw: radians(0), pitch: radians(0), roll: radians(0) },
        },
    };
}
