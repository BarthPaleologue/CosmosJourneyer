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
    astronomicalUnitToMeters,
    barToPascal,
    celsiusToKelvin,
    degreesToRadians,
    durationToSeconds,
    EarthMagneticDipoleMoment,
    kelvin,
    kilograms,
    MercuryMagneticDipoleMoment,
    UranusMagneticDipoleMoment,
    NeptuneMagneticDipoleMoment,
    meters,
    pascals,
    radians,
} from "@cosmos-journeyer/physics";
import type {
    GasPlanetModel,
    TelluricPlanetModel,
    TelluricSatelliteModel,
    StarSystemModel,
} from "@cosmos-journeyer/universe-model";

import { getJupiterModel } from "./jupiter";
import { getSaturnModel } from "./saturn";
import { getSunModel } from "./sun";

/**
 * @returns Sol system model with fixed coordinates and orbital-object hierarchy.
 */
export function getSolSystemModel(): StarSystemModel {
    const sun = getSunModel();

    const mercury: TelluricPlanetModel = {
        id: "mercury",
        name: "Mercury",
        type: "telluricPlanet",
        magneticField: {
            north: { latitude: radians(Math.PI / 2), longitude: radians(0) },
            magnitude: MercuryMagneticDipoleMoment,
        },
        radius: meters(2_439.7e3),
        mass: kilograms(3.301e23),
        spin: {
            siderealPeriod: durationToSeconds({ days: 58.646 }),
            axialTilt: degreesToRadians(0.034),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        composition: {
            rock: 1,
        },
        temperature: {
            min: kelvin(437),
            max: kelvin(437),
        },
        orbit: {
            parentIds: [sun.id],
            semiMajorAxis: astronomicalUnitToMeters(0.38),
            eccentricity: 0.2056,
            p: 2,
            plane: {
                inclination: degreesToRadians(7),
                longitudeOfAscendingNode: degreesToRadians(48.331),
            },
            argumentOfPeriapsis: degreesToRadians(29.124),
            initialMeanAnomaly: radians(0),
        },
        terrainSettings: {
            continents_fragmentation: 0.1,
            continents_frequency: 1,

            bumps_frequency: 10,
            max_bump_height: meters(15e3),

            max_mountain_height: meters(0e3),
            continent_base_height: meters(0),

            mountains_frequency: 0,
        },
        atmosphere: null,
        rings: null,
        clouds: null,
        ocean: null,
        seed: 0,
    };

    const venus: TelluricPlanetModel = {
        id: "venus",
        name: "Venus",
        type: "telluricPlanet",
        magneticField: null,
        radius: meters(6_051.8e3),
        mass: kilograms(4.865e24),
        spin: {
            siderealPeriod: durationToSeconds({ days: 243.0226 }),
            axialTilt: degreesToRadians(177.36),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        composition: {
            rock: 1,
        },
        temperature: {
            min: kelvin(719),
            max: kelvin(763),
        },
        orbit: {
            parentIds: [sun.id],
            semiMajorAxis: meters(108_209_500e3),
            eccentricity: 0.0067,
            plane: {
                inclination: degreesToRadians(3.39),
                longitudeOfAscendingNode: degreesToRadians(76.68),
            },
            argumentOfPeriapsis: degreesToRadians(54.88),
            initialMeanAnomaly: radians(0),
            p: 2,
        },
        terrainSettings: {
            continents_fragmentation: 0.1,
            continents_frequency: 1,

            bumps_frequency: 10,
            max_bump_height: meters(15e3),

            max_mountain_height: meters(20e3),
            continent_base_height: meters(0),

            mountains_frequency: 5,
        },
        rings: null,
        atmosphere: {
            seaLevelPressure: barToPascal(93),
            greenHouseEffectFactor: 0.99,
            gasMix: [
                ["CO2", 0.96],
                ["N2", 0.04],
            ],
            aerosols: { tau550: 30, settlingCoefficient: 0.3, particleRadius: 1e-6, angstromExponent: 0.1 },
        },
        clouds: {
            layerRadius: meters(6_051.8e3 + 10e3),
            smoothness: 0.7,
            specularPower: 2,
            frequency: 4,
            detailFrequency: 12,
            coverage: 0,
            sharpness: 2.5,
            color: { r: 0.8, g: 0.8, b: 0.1 },
            worleySpeed: 0.0005,
            detailSpeed: 0.003,
        },
        ocean: null,
        seed: 0,
    };

    const earth: TelluricPlanetModel = {
        id: "earth",
        name: "Earth",
        type: "telluricPlanet",
        magneticField: {
            north: { latitude: degreesToRadians(79), longitude: radians(0) },
            magnitude: EarthMagneticDipoleMoment,
        },
        radius: meters(6_371e3),
        mass: kilograms(5.972e24),
        spin: {
            siderealPeriod: durationToSeconds({ hours: 23, minutes: 56, seconds: 4 }),
            axialTilt: degreesToRadians(23.44),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        composition: {
            rock: 0.9998,
            h2o: 0.0002,
        },
        temperature: {
            min: celsiusToKelvin(-50),
            max: celsiusToKelvin(50),
        },
        orbit: {
            parentIds: [sun.id],
            semiMajorAxis: meters(149_597_870e3),
            eccentricity: 0.0167,
            plane: {
                inclination: degreesToRadians(0),
                longitudeOfAscendingNode: degreesToRadians(0),
            },
            argumentOfPeriapsis: degreesToRadians(114.20783),
            initialMeanAnomaly: radians(0),
            p: 2,
        },
        terrainSettings: {
            continents_frequency: 1,
            continents_fragmentation: 0.65,

            bumps_frequency: 30,

            max_bump_height: meters(1.5e3),
            max_mountain_height: meters(10e3),
            continent_base_height: meters(10e3 * 1.9),

            mountains_frequency: 360,
        },
        rings: null,
        atmosphere: {
            seaLevelPressure: barToPascal(1),
            greenHouseEffectFactor: 0.5,
            gasMix: [
                ["N2", 0.78],
                ["O2", 0.21],
                ["Ar", 0.01],
            ],
            aerosols: { tau550: 0.05, settlingCoefficient: 0.15, particleRadius: 0.5e-6, angstromExponent: 0 },
        },
        clouds: {
            layerRadius: meters(6_371e3 + 30e3),
            smoothness: 0.7,
            specularPower: 2,
            frequency: 4,
            detailFrequency: 12,
            coverage: 0.5,
            sharpness: 2.5,
            color: { r: 0.8, g: 0.8, b: 0.8 },
            worleySpeed: 0.0005,
            detailSpeed: 0.003,
        },
        ocean: {
            depth: meters(10e3),
        },
        seed: 0,
    };

    const moon: TelluricSatelliteModel = {
        id: "moon",
        name: "Moon",
        type: "telluricSatellite",
        magneticField: null,
        radius: meters(1_737.1e3),
        mass: kilograms(7.342e22),
        spin: {
            siderealPeriod: durationToSeconds({ days: 27.321_661 }),
            axialTilt: degreesToRadians(6.687),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        composition: {
            rock: 1,
        },
        temperature: {
            min: kelvin(100),
            max: kelvin(100),
        },
        orbit: {
            parentIds: [earth.id],
            semiMajorAxis: meters(384_400e3),
            eccentricity: 0.0549,
            plane: {
                inclination: degreesToRadians(5.145),
                longitudeOfAscendingNode: degreesToRadians(125.08),
            },
            argumentOfPeriapsis: degreesToRadians(318.15),
            initialMeanAnomaly: radians(0),
            p: 2,
        },
        terrainSettings: {
            continents_fragmentation: 0.1,
            continents_frequency: 1,

            bumps_frequency: 10,
            max_bump_height: meters(15e3),

            max_mountain_height: meters(0e3),
            continent_base_height: meters(0),

            mountains_frequency: 0,
        },
        atmosphere: null,
        clouds: null,
        ocean: null,
        seed: 0,
    };

    const mars: TelluricPlanetModel = {
        id: "mars",
        name: "Mars",
        type: "telluricPlanet",
        magneticField: null,
        radius: meters(3_389.5e3),
        mass: kilograms(6.4171e23),
        spin: {
            siderealPeriod: durationToSeconds({ hours: 24, minutes: 37, seconds: 23 }),
            axialTilt: degreesToRadians(25.19),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        composition: {
            rock: 1,
        },
        temperature: {
            min: celsiusToKelvin(-140),
            max: celsiusToKelvin(20),
        },
        orbit: {
            parentIds: [sun.id],
            semiMajorAxis: meters(227_939_200e3),
            eccentricity: 0.0934,
            plane: {
                inclination: degreesToRadians(1.85),
                longitudeOfAscendingNode: degreesToRadians(49.558),
            },
            argumentOfPeriapsis: degreesToRadians(286.502),
            initialMeanAnomaly: radians(0),
            p: 2,
        },
        terrainSettings: {
            continents_fragmentation: 0.1,
            continents_frequency: 1,

            bumps_frequency: 10,
            max_bump_height: meters(15e3),

            max_mountain_height: meters(0e3),
            continent_base_height: meters(0),

            mountains_frequency: 0,
        },
        atmosphere: {
            seaLevelPressure: barToPascal(0.006),
            greenHouseEffectFactor: 0.1,
            gasMix: [
                ["CO2", 0.95],
                ["N2", 0.03],
                ["Ar", 0.01],
                ["O2", 0.01],
            ],
            aerosols: { tau550: 0.1, settlingCoefficient: 1, particleRadius: 1e-6, angstromExponent: 0.6 },
        },
        rings: null,
        clouds: null,
        ocean: null,
        seed: 0,
    };

    const jupiter = getJupiterModel([sun.id]);

    const saturn = getSaturnModel([sun.id]);

    const uranus: GasPlanetModel = {
        id: "uranus",
        name: "Uranus",
        type: "gasPlanet",
        radius: meters(25_362e3),
        mass: kilograms(8.681e25),
        spin: {
            siderealPeriod: durationToSeconds({ hours: 17, minutes: 14, seconds: 52 }),
            axialTilt: degreesToRadians(97.77),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        orbit: {
            parentIds: [sun.id],
            semiMajorAxis: meters(2_872_463_270e3),
            eccentricity: 0.0565,
            plane: {
                inclination: degreesToRadians(0.77),
                longitudeOfAscendingNode: degreesToRadians(74.229),
            },
            argumentOfPeriapsis: degreesToRadians(96.541),
            initialMeanAnomaly: radians(0),
            p: 2,
        },
        magneticField: {
            north: { latitude: degreesToRadians(31), longitude: radians(0) },
            magnitude: UranusMagneticDipoleMoment,
        },
        colorPalette: {
            type: "textured",
            textureId: "uranus",
        },
        atmosphere: {
            seaLevelPressure: pascals(100_000),
            greenHouseEffectFactor: 0.5,
            gasMix: [
                ["H2", 0.83],
                ["He", 0.15],
                ["CH4", 0.02],
            ],
            aerosols: { tau550: 0.08, settlingCoefficient: 1, particleRadius: 1e-7, angstromExponent: 0.9 },
        },
        rings: {
            innerRadius: meters(50_724e3),
            outerRadius: meters(62_000e3),
            type: "textured",
            textureId: "uranus",
        },
        seed: 0,
    };

    const neptune: GasPlanetModel = {
        id: "neptune",
        name: "Neptune",
        type: "gasPlanet",
        radius: meters(24_622e3),
        mass: kilograms(1.024e26),
        spin: {
            siderealPeriod: durationToSeconds({ hours: 16, minutes: 6, seconds: 36 }),
            axialTilt: degreesToRadians(28.32),
            axisAzimuth: radians(0),
            initialRotationAngle: radians(0),
        },
        orbit: {
            parentIds: [sun.id],
            semiMajorAxis: meters(4_495_060_000e3),
            eccentricity: 0.0086,
            plane: {
                inclination: degreesToRadians(1.77),
                longitudeOfAscendingNode: degreesToRadians(131.72169),
            },
            argumentOfPeriapsis: degreesToRadians(265.646853),
            initialMeanAnomaly: radians(0),
            p: 2,
        },
        magneticField: {
            north: { latitude: degreesToRadians(43), longitude: radians(0) },
            magnitude: NeptuneMagneticDipoleMoment,
        },
        colorPalette: {
            type: "textured",
            textureId: "neptune",
        },
        atmosphere: {
            seaLevelPressure: pascals(100_000),
            greenHouseEffectFactor: 0.7,
            gasMix: [
                ["H2", 0.8],
                ["He", 0.19],
                ["CH4", 0.01],
            ],
            aerosols: { tau550: 0.5, settlingCoefficient: 1, particleRadius: 2.4e-7, angstromExponent: 1 },
        },
        rings: null,
        seed: 0,
    };

    return {
        name: "Sol",
        coordinates: {
            starSectorX: 0,
            starSectorY: 0,
            starSectorZ: 0,
            localX: 0,
            localY: 0,
            localZ: 0,
        },
        stellarObjects: [sun],
        planets: [mercury, venus, earth, mars, jupiter, saturn, uranus, neptune],
        satellites: [moon],
        anomalies: [],
    };
}
