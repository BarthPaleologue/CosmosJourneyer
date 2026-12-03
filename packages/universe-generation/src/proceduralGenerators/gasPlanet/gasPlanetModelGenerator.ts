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
import { hsvToRgb } from "#/utils/colors";
import { GenerationSteps } from "#/utils/generationSteps";
import {
    degreesToRadians,
    pascals,
    getCoolGasGiantRadiusFromMass,
    ampereSquareMeters,
    meters,
    radians,
    seconds,
} from "@cosmos-journeyer/physics";
import type { Meters } from "@cosmos-journeyer/physics";
import { getRngFromSeed, normalRandom, randRange, randRangeInt, uniformRandBool } from "@cosmos-journeyer/random";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import { getCelestialBodyRadius } from "@cosmos-journeyer/universe-model";
import type { GasPlanetModel, Orbit, SpinModel, StellarObjectModel } from "@cosmos-journeyer/universe-model";

import { getGasPlanetOrbitRadius, sampleGasPlanetMass } from "./gasPlanetModelHelpers";

/**
 * @param id Identifier assigned to the generated object.
 * @param seed Seed for reproducible procedural choices.
 * @param name Display name assigned to the generated object.
 * @param parentBodies Orbital ancestors that define the object's parent path.
 * @returns A gas planet model with seeded physical and orbital properties.
 */
export function generateGasPlanetModel(
    id: string,
    seed: number,
    name: string,
    // eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types -- Branded quantities are immutable; the rule does not recognize brands nested in object types.
    parentBodies: DeepReadonly<Array<StellarObjectModel>>,
): GasPlanetModel {
    const rng = getRngFromSeed(seed);

    const mass = sampleGasPlanetMass(rng);

    const radius = getCoolGasGiantRadiusFromMass(mass);

    const orbitRadiuses: Array<Meters> = [];
    for (const parent of parentBodies) {
        const parentOrbitRadius = getGasPlanetOrbitRadius(
            parent.blackBodyTemperature,
            getCelestialBodyRadius(parent),
            rng,
        );
        orbitRadiuses.push(parentOrbitRadius);
    }

    const orbitRadius = meters(parentBodies.length > 0 ? Math.max(...orbitRadiuses) : 0);

    let parentAverageInclination = 0;
    let parentAverageAxialTilt = 0;
    if (parentBodies.length > 0) {
        for (const parent of parentBodies) {
            parentAverageInclination += parent.orbit.plane.inclination;
            parentAverageAxialTilt += parent.spin.axialTilt;
        }
        parentAverageInclination /= parentBodies.length;
        parentAverageAxialTilt /= parentBodies.length;
    }

    const parentIds = parentBodies.map((body) => body.id);

    const orbit: Orbit = {
        parentIds: parentIds,
        semiMajorAxis: orbitRadius,
        p: 2,
        plane: {
            inclination: radians(
                parentAverageInclination +
                    parentAverageAxialTilt +
                    degreesToRadians(normalRandom(0, 5, rng, GenerationSteps.ORBIT + 10)),
            ),
            longitudeOfAscendingNode: radians(0),
        },
        eccentricity: 0,
        argumentOfPeriapsis: radians(0),
        initialMeanAnomaly: radians(0),
    };

    const spin: SpinModel = {
        siderealPeriod: seconds((24 * 60 * 60) / 10),
        axialTilt: radians(normalRandom(0, degreesToRadians(25), rng, GenerationSteps.AXIAL_TILT)),
        axisAzimuth: radians(0),
        initialRotationAngle: radians(0),
    };

    const rings = uniformRandBool(0.8, rng, GenerationSteps.RINGS) ? generateSeededRingsModel(radius, rng) : null;

    // color palette
    const hue1 = normalRandom(240, 30, rng, 70);
    const hue2 = normalRandom(0, 180, rng, 72);

    const divergence = -180;

    const color1 = hsvToRgb({ h: hue1 % 360, s: randRange(0.4, 0.9, rng, 72), v: randRange(0.7, 0.9, rng, 73) });
    const color2 = hsvToRgb({ h: hue2 % 360, s: randRange(0.6, 0.9, rng, 74), v: randRange(0.0, 0.3, rng, 75) });
    const color3 = hsvToRgb({
        h: (hue1 + divergence) % 360,
        s: randRange(0.4, 0.9, rng, 76),
        v: randRange(0.7, 0.9, rng, 77),
    });

    const colorSharpness = randRangeInt(40, 80, rng, 80) / 10;

    return {
        type: "gasPlanet",
        id,
        name,
        seed,
        radius,
        orbit,
        spin,
        mass,
        atmosphere: {
            seaLevelPressure: pascals(100_000),
            greenHouseEffectFactor: 0.5,
            gasMix: [
                ["H2", 0.9],
                ["He", 0.1],
            ],
            aerosols: {
                tau550: 0.1,
                settlingCoefficient: 0.5,
                particleRadius: 1.5e-7,
                angstromExponent: 0.8,
            },
        },
        magneticField: {
            north: {
                latitude: radians(Math.PI / 2 - randRange(0, Math.PI / 3, rng, GenerationSteps.MAGNETIC_FIELD)),
                longitude: radians(randRange(0, 2 * Math.PI, rng, GenerationSteps.MAGNETIC_FIELD + 1)),
            },
            magnitude: ampereSquareMeters(10 ** randRange(24, 28, rng, GenerationSteps.MAGNETIC_FIELD + 2)),
        },
        rings,
        colorPalette: {
            type: "procedural",
            color1: color1,
            color2: color2,
            color3: color3,
            colorSharpness: colorSharpness,
        },
    };
}
