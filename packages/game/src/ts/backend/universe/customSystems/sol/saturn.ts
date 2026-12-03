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

import {
    degreesToRadians,
    durationToSeconds,
    pascals,
    kilograms,
    SaturnMagneticDipoleMoment,
    meters,
    radians,
} from "@cosmos-journeyer/physics";
import type { GasPlanetModel, OrbitalObjectId } from "@cosmos-journeyer/universe-model";

/**
 * @param parentIds - IDs of the containing system and orbital parent used to construct its model ID.
 * @returns Saturn model with its configured physical properties and orbit.
 */
export function getSaturnModel(parentIds: ReadonlyArray<OrbitalObjectId>): GasPlanetModel {
    return {
        id: "saturn",
        name: "Saturn",
        type: "gasPlanet",
        radius: meters(58_232e3),
        mass: kilograms(5.683e26),
        spin: {
            siderealPeriod: durationToSeconds({ hours: 10, minutes: 33, seconds: 38 }),
            axialTilt: degreesToRadians(26.73),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        orbit: {
            parentIds: [...parentIds],
            semiMajorAxis: meters(1_433_449_370e3),
            eccentricity: 0.0565,
            plane: {
                inclination: degreesToRadians(2.49),
                longitudeOfAscendingNode: degreesToRadians(113.715),
            },
            argumentOfPeriapsis: degreesToRadians(336.092),
            initialMeanAnomaly: radians(0),
            p: 2,
        },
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
            north: { latitude: degreesToRadians(90), longitude: radians(0) },
            magnitude: SaturnMagneticDipoleMoment,
        },
        colorPalette: {
            type: "textured",
            textureId: "saturn",
        },
        rings: {
            innerRadius: meters(74_658e3),
            outerRadius: meters(136_775e3),
            type: "textured",
            textureId: "saturn",
        },
        seed: 0,
    };
}
