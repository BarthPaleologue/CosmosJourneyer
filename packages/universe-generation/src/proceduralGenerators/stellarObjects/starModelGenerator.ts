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

import { generateSeededRingsModel } from "#/proceduralGenerators/ringsModelGenerator";
import { GenerationSteps } from "#/utils/generationSteps";
import { kelvin, kilograms, meters, radians, seconds, SolarRadius } from "@cosmos-journeyer/physics";
import type { Kelvin, Meters, StellarType } from "@cosmos-journeyer/physics";
import { getRngFromSeed, wheelOfFortune, randRange, randRangeInt, uniformRandBool } from "@cosmos-journeyer/random";
import { assertUnreachable } from "@cosmos-journeyer/typescript";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { OrbitalObjectModel, Orbit, StarModel, SpinModel } from "@cosmos-journeyer/universe-model";

/**
 * @param id Identifier assigned to the generated object.
 * @param seed Seed for reproducible procedural choices.
 * @param name Display name assigned to the generated object.
 * @param parentBodies Orbital ancestors that define the object's parent path.
 * @returns A star model with seeded physical and orbital properties.
 */
export function generateStarModel(
    id: string,
    seed: number,
    name: string,
    // eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types -- Branded quantities are immutable; the rule does not recognize brands nested in object types.
    parentBodies: DeepReadonly<Array<OrbitalObjectModel>>,
): StarModel {
    const rng = getRngFromSeed(seed);

    const RING_PROPORTION = 0.2;

    const stellarType = getRandomStellarType(rng);

    const temperature = getRandomTemperatureFromStellarType(stellarType, rng);
    const mass = kilograms(1.9885e30);

    const spin: SpinModel = {
        siderealPeriod: seconds(24 * 60 * 60),
        axialTilt: radians(0),
        axisAzimuth: radians(0),
        initialRotationAngle: radians(0),
    };

    const radius = getRandomRadiusFromStellarType(stellarType, rng);

    const orbitRadius = meters(rng(GenerationSteps.ORBIT) * 5000000e3);

    const parentIds = parentBodies.map((body) => body.id);

    const orbit: Orbit = {
        parentIds: parentIds,
        semiMajorAxis: parentBodies.length > 0 ? orbitRadius : meters(0),
        eccentricity: 0,
        p: 2,
        plane: {
            inclination: radians(0),
            longitudeOfAscendingNode: radians(0),
        },
        argumentOfPeriapsis: radians(0),
        initialMeanAnomaly: radians(0),
    };

    const rings = uniformRandBool(RING_PROPORTION, rng, GenerationSteps.RINGS)
        ? generateSeededRingsModel(radius, rng)
        : null;

    return {
        type: "star",
        id,
        name,
        seed,
        radius,
        orbit,
        blackBodyTemperature: temperature,
        mass,
        spin,
        rings,
    };
}

/**
 * @param rng Indexed random source for reproducible selection.
 * @returns A stellar spectral type sampled from the configured distribution.
 */
export function getRandomStellarType(rng: (step: number) => number): StellarType {
    return wheelOfFortune(
        [
            ["M", 0.765],
            ["K", 0.121],
            ["G", 0.076],
            ["F", 0.03],
            ["A", 0.006],
            ["B", 0.0013],
            ["O", 0.0000003],
        ] as const,
        rng(GenerationSteps.STELLAR_TYPE),
    );
}

/**
 * @param stellarType Spectral class used to select the temperature range.
 * @param rng Indexed random source for reproducible sampling.
 * @returns A sampled temperature in kelvins.
 */
export function getRandomTemperatureFromStellarType(stellarType: StellarType, rng: (step: number) => number): Kelvin {
    switch (stellarType) {
        case "M":
            return kelvin(randRangeInt(2100, 3400, rng, GenerationSteps.TEMPERATURE));
        case "K":
            return kelvin(randRangeInt(3400, 4900, rng, GenerationSteps.TEMPERATURE));
        case "G":
            return kelvin(randRangeInt(4900, 5700, rng, GenerationSteps.TEMPERATURE));
        case "F":
            return kelvin(randRangeInt(5700, 7200, rng, GenerationSteps.TEMPERATURE));
        case "A":
            return kelvin(randRangeInt(7200, 9700, rng, GenerationSteps.TEMPERATURE));
        case "B":
            return kelvin(randRangeInt(9700, 30000, rng, GenerationSteps.TEMPERATURE));
        case "O":
            return kelvin(randRangeInt(30000, 52000, rng, GenerationSteps.TEMPERATURE));
        default:
            return assertUnreachable(stellarType);
    }
}

/**
 * @param stellarType Spectral class used to select the radius range.
 * @param rng Indexed random source for reproducible sampling.
 * @returns A sampled stellar radius in meters.
 */
export function getRandomRadiusFromStellarType(stellarType: StellarType, rng: (step: number) => number): Meters {
    switch (stellarType) {
        case "M":
            return meters(randRange(0.5, 0.7, rng, GenerationSteps.RADIUS) * SolarRadius);
        case "K":
            return meters(randRange(0.7, 0.9, rng, GenerationSteps.RADIUS) * SolarRadius);
        case "G":
            return meters(randRange(0.9, 1.1, rng, GenerationSteps.RADIUS) * SolarRadius);
        case "F":
            return meters(randRange(1.1, 1.4, rng, GenerationSteps.RADIUS) * SolarRadius);
        case "A":
            return meters(randRange(1.4, 1.8, rng, GenerationSteps.RADIUS) * SolarRadius);
        case "B":
            return meters(randRange(1.8, 6.6, rng, GenerationSteps.RADIUS) * SolarRadius);
        case "O":
            return meters(randRange(6.6, 15.0, rng, GenerationSteps.RADIUS) * SolarRadius);
        default:
            return assertUnreachable(stellarType);
    }
}
