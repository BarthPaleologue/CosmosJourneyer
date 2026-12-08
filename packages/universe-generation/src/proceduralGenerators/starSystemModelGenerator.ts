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

import { SeedHalfRange } from "#/constants";
import { Alphabet } from "#/utils/strings/alphabets";
import { romanNumeral } from "#/utils/strings/romanNumerals";
import { generateStarName } from "#/utils/strings/starNameGenerator";
import { getRngFromSeed, centeredRand, randRangeInt, uniformRandBool } from "@cosmos-journeyer/random";
import { assertUnreachable } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, NonEmptyArray } from "@cosmos-journeyer/typescript";
import { createOrbitalObjectId } from "@cosmos-journeyer/universe-model";
import type {
    StarSystemCoordinates,
    PlanetModel,
    StellarObjectModel,
    TelluricSatelliteModel,
    StarSystemModel,
} from "@cosmos-journeyer/universe-model";

import { generateGasPlanetModel } from "./gasPlanet/gasPlanetModelGenerator";
import { generateBlackHoleModel } from "./stellarObjects/blackHoleModelGenerator";
import { generateNeutronStarModel } from "./stellarObjects/neutronStarModelGenerator";
import { generateStarModel } from "./stellarObjects/starModelGenerator";
import { generateTelluricPlanetModel } from "./telluricPlanetModelGenerator";
import { generateTelluricSatelliteModel } from "./telluricSatelliteModelGenerator";

const GenerationSteps = {
    NAME: 0,
    NB_STARS: 20,
    STARS: 21,
    STELLAR_OBJECT_SEED: 100,
    NB_PLANETS: 30,
    PLANETS: 200,
    PLANET_TYPE: 400,
    NB_MOONS: 10,
    MOONS: 11,
} as const satisfies Record<string, number>;

/**
 * Generates a new star system data model given a seed using a pseudo-random number generator.
 * @param systemRng The pseudo-random generator for the star system.
 * @param coordinates The coordinates of the star system within the galaxy.
 * @returns The data model of the generated star system.
 */
export function generateStarSystemModel(
    systemRng: (step: number) => number,
    coordinates: DeepReadonly<StarSystemCoordinates>,
): StarSystemModel {
    const systemName = generateStarName(systemRng, GenerationSteps.NAME);

    // generate stellar objects of the system first (we can assume the other objects don't have a significant influence on the stellar objects)
    const stellarObjects: Array<StellarObjectModel> = [];

    const stellarObjectType = getBodyTypeOfStellarObject(systemRng, 0);
    const seed = centeredRand(systemRng, GenerationSteps.STELLAR_OBJECT_SEED + 0) * SeedHalfRange;
    const stellarObjectName = `${systemName} ${Alphabet.charAt(0).toUpperCase()}`;
    switch (stellarObjectType) {
        case "star":
            stellarObjects.push(generateStarModel(createOrbitalObjectId([], "star", 0), seed, stellarObjectName, []));
            break;
        case "blackHole":
            stellarObjects.push(
                generateBlackHoleModel(createOrbitalObjectId([], "blackHole", 0), seed, stellarObjectName, []),
            );
            break;
        case "neutronStar":
            stellarObjects.push(
                generateNeutronStarModel(createOrbitalObjectId([], "neutronStar", 0), seed, stellarObjectName, []),
            );
            break;
        default:
            assertUnreachable(stellarObjectType);
    }

    // Afterward planets are generated. We can assume they only depend on the stellar objects.
    const planets: Array<PlanetModel> = [];
    const satellites: Array<TelluricSatelliteModel> = [];

    const firstStellarObject = stellarObjects[0];
    if (firstStellarObject === undefined) {
        throw new Error("No stellar objects were generated for the star system");
    }

    const nbPlanets =
        firstStellarObject.type === "blackHole" ? 0 : randRangeInt(0, 7, systemRng, GenerationSteps.NB_PLANETS);
    for (let i = 0; i < nbPlanets; i++) {
        const bodyType = uniformRandBool(0.5, systemRng, GenerationSteps.PLANET_TYPE + i)
            ? "telluricPlanet"
            : "gasPlanet";
        const planetName = `${systemName} ${romanNumeral(i + 1)}`;
        const parentIds = stellarObjects.map((object) => object.id);

        const planetSeed = centeredRand(systemRng, GenerationSteps.PLANETS + i) * SeedHalfRange;

        switch (bodyType) {
            case "telluricPlanet":
                planets.push(
                    generateTelluricPlanetModel(
                        createOrbitalObjectId(parentIds, "telluricPlanet", i),
                        planetSeed,
                        planetName,
                        stellarObjects,
                    ),
                );
                break;
            case "gasPlanet":
                planets.push(
                    generateGasPlanetModel(
                        createOrbitalObjectId(parentIds, "gasPlanet", i),
                        planetSeed,
                        planetName,
                        stellarObjects,
                    ),
                );
                break;
            default:
                assertUnreachable(bodyType);
        }
    }

    // For each planet, generate satellites
    planets.forEach((planet) => {
        const planetRng = getRngFromSeed(planet.seed);
        const nbMoons =
            planet.type === "gasPlanet"
                ? randRangeInt(0, 3, planetRng, GenerationSteps.NB_MOONS)
                : randRangeInt(0, 2, planetRng, GenerationSteps.NB_MOONS);

        for (let j = 0; j < nbMoons; j++) {
            const satelliteName = `${planet.name}${Alphabet[j]}`;
            const satelliteSeed = centeredRand(planetRng, GenerationSteps.MOONS + j) * SeedHalfRange;
            const satelliteId = createOrbitalObjectId([planet.id], "telluricSatellite", j);
            const satelliteModel = generateTelluricSatelliteModel(
                satelliteId,
                satelliteSeed,
                satelliteName,
                [planet],
                stellarObjects,
            );
            satellites.push(satelliteModel);
        }
    });

    const [primaryBody, ...otherStellarObjects] = stellarObjects;
    if (primaryBody === undefined) {
        throw new Error("No stellar objects were generated for the star system");
    }
    const nonEmptyStellarObjects: NonEmptyArray<StellarObjectModel> = [primaryBody, ...otherStellarObjects];

    const systemModel: StarSystemModel = {
        name: systemName,
        coordinates,
        stellarObjects: nonEmptyStellarObjects,
        planets: planets,
        satellites: satellites,
    };

    return systemModel;
}

/**
 * Get the body type of the stellar object at the given index using real-world statistics.
 * @param rng Random number generator
 * @param index Index of the stellar object
 * @see https://physics.stackexchange.com/questions/442154/how-common-are-neutron-stars
 * @returns The stellar object type sampled for this index.
 */
function getBodyTypeOfStellarObject(
    rng: (index: number) => number,
    index: number,
): "star" | "blackHole" | "neutronStar" {
    // percentages are taken from https://physics.stackexchange.com/questions/442154/how-common-are-neutron-stars
    const sample = rng(GenerationSteps.STARS + index);
    if (sample < 0.0006) {
        return "blackHole";
    }
    if (sample < 0.0026) {
        return "neutronStar";
    }

    return "star";
}
