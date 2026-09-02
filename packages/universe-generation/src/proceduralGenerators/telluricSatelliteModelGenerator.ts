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

import { CloudLayerHeight } from "#/constants";
import { GenerationSteps } from "#/utils/generationSteps";
import { clamp } from "#/utils/math";
import {
    computeEffectiveTemperature,
    degreesToRadians,
    EarthMass,
    EarthRadius,
    EarthSeaLevelPressure,
    getOceanDepth,
    getOrbitalPeriod,
    hasLiquidWater,
    kelvin,
    kilograms,
    meters,
    MoonMass,
    pascals,
    radians,
} from "@cosmos-journeyer/physics";
import type { Kilograms, Meters } from "@cosmos-journeyer/physics";
import { getRngFromSeed, normalRandom } from "@cosmos-journeyer/random";
import type { DeepReadonly, NonEmptyArray } from "@cosmos-journeyer/typescript";
import { getCelestialBodyRadius } from "@cosmos-journeyer/universe-model";
import type {
    AtmosphereModel,
    CloudsModel,
    PlanetModel,
    StellarObjectModel,
    OceanModel,
    Orbit,
    TelluricSatelliteModel,
    SpinModel,
} from "@cosmos-journeyer/universe-model";

import { generateCloudsModel } from "./cloudsModelGenerator";
import { generateTelluricMagneticFieldModel } from "./telluricMagneticFieldModelGenerator";
import { getTemperatureRange } from "./temperatureRange";

/**
 * @param id Identifier assigned to the generated object.
 * @param seed Seed for reproducible procedural choices.
 * @param name Display name assigned to the generated object.
 * @param parentBodies Orbital ancestors that define the object's parent path.
 * @param stellarObjects Stellar objects in the containing system.
 * @returns A rocky satellite model with seeded physical and orbital properties.
 */
export function generateTelluricSatelliteModel(
    id: string,
    seed: number,
    name: string,
    // eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types -- Branded quantities are immutable; the rule does not recognize brands nested in object types.
    parentBodies: DeepReadonly<NonEmptyArray<PlanetModel>>,
    // eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types -- Branded quantities are immutable; the rule does not recognize brands nested in object types.
    stellarObjects: DeepReadonly<Array<StellarObjectModel>>,
): TelluricSatelliteModel {
    const rng = getRngFromSeed(seed);

    const isSatelliteOfTelluric = parentBodies.some((parent) => parent.type === "telluricPlanet");
    const isSatelliteOfGas = parentBodies.some((parent) => parent.type === "gasPlanet");

    let radius: Meters;
    if (isSatelliteOfTelluric) {
        radius = meters(Math.max(0.03, normalRandom(0.06, 0.03, rng, GenerationSteps.RADIUS)) * EarthRadius);
    } else if (isSatelliteOfGas) {
        radius = meters(Math.max(0.03, normalRandom(0.25, 0.15, rng, GenerationSteps.RADIUS)) * EarthRadius);
    } else {
        throw new Error("Satellite is not around telluric or gas planet. Something is missing!");
    }

    let mass: Kilograms;
    if (isSatelliteOfTelluric) {
        mass = kilograms(MoonMass * (radius / 1_735e3) ** 3);
    } else {
        mass = kilograms(EarthMass * (radius / 6_371e3) ** 3);
    }

    let pressure = pascals(
        Math.max(normalRandom(EarthSeaLevelPressure, 0.2 * EarthSeaLevelPressure, rng, GenerationSteps.PRESSURE), 0),
    );
    if (isSatelliteOfTelluric || radius <= 0.3 * EarthRadius) {
        pressure = pascals(0);
    }

    const stellarParents: Array<{ stellarObject: DeepReadonly<StellarObjectModel>; distance: Meters }> = [];
    for (const stellarObject of stellarObjects) {
        let averageSemiMajorAxis = 0;
        let count = 0;
        for (const parent of parentBodies) {
            if (parent.orbit.parentIds.includes(stellarObject.id)) {
                averageSemiMajorAxis += parent.orbit.semiMajorAxis;
                count++;
            }
        }
        if (count > 0) {
            stellarParents.push({ stellarObject, distance: meters(averageSemiMajorAxis / count) });
        }
    }

    const effectiveTemperature = computeEffectiveTemperature(
        stellarParents.map(({ stellarObject, distance }) => ({
            temperature: stellarObject.blackBodyTemperature,
            radius: getCelestialBodyRadius(stellarObject),
            distance,
        })),
        0.3,
    );

    const temperatureRange = getTemperatureRange(effectiveTemperature, kelvin(40), pressure);

    const waterAmount = clamp(normalRandom(0.5, 0.1, rng, GenerationSteps.WATER_AMOUNT), 0, 1);

    const atmosphere: AtmosphereModel | null =
        pressure > 0
            ? {
                  seaLevelPressure: pressure,
                  greenHouseEffectFactor: 0.5,
                  gasMix: [
                      ["N2", 0.78],
                      ["O2", 0.21],
                      ["Ar", 0.01],
                  ],
                  aerosols: {
                      tau550: 0.05,
                      settlingCoefficient: 0.15,
                      particleRadius: 0.5e-6,
                      angstromExponent: 0,
                  },
              }
            : null;

    const canHaveLiquidWater = hasLiquidWater(pressure, temperatureRange.min, temperatureRange.max);

    let oceanCoverage = clamp(normalRandom(0.8, 0.1, rng, GenerationSteps.TERRAIN), 0.1, 0.95);
    if (pressure === 0) {
        oceanCoverage = 0.0;
    }

    const ocean: OceanModel | null = canHaveLiquidWater
        ? {
              depth: getOceanDepth(radius, mass, waterAmount, oceanCoverage),
          }
        : null;

    if (ocean === null) {
        oceanCoverage /= 1.3;
    }

    const parentMaxRadius = parentBodies.reduce((max, body) => Math.max(max, body.radius), 0);

    let orbitRadius = parentMaxRadius * clamp(normalRandom(2.0, 0.3, rng, GenerationSteps.ORBIT), 1.2, 3.0);
    orbitRadius += parentMaxRadius * clamp(normalRandom(10, 4, rng, GenerationSteps.ORBIT), 1, 50);
    orbitRadius += 2.0 * parentMaxRadius;

    const parentMassSum = kilograms(parentBodies.reduce((sum, body) => sum + body.mass, 0));

    let parentAverageInclination = 0;
    let parentAverageAxialTilt = 0;
    for (const parent of parentBodies) {
        parentAverageInclination += parent.orbit.plane.inclination;
        parentAverageAxialTilt += parent.spin.axialTilt;
    }
    parentAverageInclination /= parentBodies.length;
    parentAverageAxialTilt /= parentBodies.length;

    const parentIds = parentBodies.map((body) => body.id);

    const orbit: Orbit = {
        parentIds: parentIds,
        semiMajorAxis: meters(orbitRadius),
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
        siderealPeriod: getOrbitalPeriod(orbit.semiMajorAxis, parentMassSum),
        axialTilt: radians(0),
        axisAzimuth: radians(0),
        initialRotationAngle: radians(0),
    };

    const averageTemperature = kelvin((temperatureRange.min + temperatureRange.max) / 2);
    const clouds: CloudsModel | null =
        ocean !== null
            ? generateCloudsModel(
                  meters(radius + ocean.depth),
                  CloudLayerHeight,
                  oceanCoverage,
                  averageTemperature,
                  pressure,
              )
            : null;

    const terrainSettings = {
        continents_frequency: radius / EarthRadius,
        continents_fragmentation: oceanCoverage,
        bumps_frequency: (30 * radius) / EarthRadius,

        max_bump_height: meters(1.5e3),
        max_mountain_height: meters(10e3),
        continent_base_height: meters(5e3 + (ocean?.depth ?? 0)),

        mountains_frequency: (60 * radius) / EarthRadius,
    };

    return {
        type: "telluricSatellite",
        id,
        seed,
        name,
        mass,
        radius,
        spin,
        composition: {
            rock: 1 - waterAmount,
            h2o: waterAmount,
        },
        orbit,
        terrainSettings,
        temperature: temperatureRange,
        atmosphere,
        magneticField: generateTelluricMagneticFieldModel(radius, 0.1, rng),
        ocean,
        clouds,
    };
}
