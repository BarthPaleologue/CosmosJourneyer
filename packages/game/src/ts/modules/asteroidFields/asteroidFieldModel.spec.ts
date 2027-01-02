import { radians } from "@cosmos-journeyer/physics";
import type {
    GasPlanetModel,
    NeutronStarModel,
    StarModel,
    StarSystemModel,
    TelluricPlanetModel,
} from "@cosmos-journeyer/universe-model";
import { describe, expect, it } from "vitest";

import { getSaturnModel } from "@/backend/universe/customSystems/sol/saturn";
import { getSolSystemModel } from "@/backend/universe/customSystems/sol/sol";

import { generateAsteroidFieldModels, getAsteroidFieldEntityId, parseAsteroidFieldModel } from "./asteroidFieldModel";

/**
 * @returns A Sol-derived fixture with ringed stars, a neutron star, and a ringed telluric planet.
 */
function createFixtureSystem(): StarSystemModel {
    const system = getSolSystemModel();
    const rings = getSaturnModel([]).rings;
    let sun: StarModel | undefined;
    for (const body of system.stellarObjects) {
        if (body.type === "star") {
            sun = body;
            break;
        }
    }
    if (rings === null || sun === undefined) {
        throw new Error("Expected Sol fixture to contain a sun and Saturn rings");
    }

    const ringedSun = { ...sun, rings };
    const neutronStar: NeutronStarModel = {
        ...sun,
        type: "neutronStar",
        id: "neutron",
        name: "Neutron",
        dipoleTilt: radians(0),
        rings,
    };
    const telluric = system.planets.find((planet) => planet.type === "telluricPlanet");
    if (telluric === undefined) {
        throw new Error("Expected Sol fixture to contain a telluric planet");
    }
    const ringedTelluric = { ...telluric, id: "ringedTelluric", name: "Ringed Telluric", rings };

    return {
        ...system,
        stellarObjects: [ringedSun, neutronStar],
        planets: system.planets.concat([ringedTelluric]),
    };
}

describe("asteroid field model generation", () => {
    it("generates one in-frame field per eligible ring-bearing star, planet type", () => {
        const system = createFixtureSystem();
        const models = generateAsteroidFieldModels(system);

        const ringedBodies: Array<StarModel | NeutronStarModel | GasPlanetModel | TelluricPlanetModel> = [];
        for (const body of system.stellarObjects) {
            if (body.type === "star" && body.rings !== null) {
                ringedBodies.push(body);
            } else if (body.type === "neutronStar" && body.rings !== null) {
                ringedBodies.push(body);
            }
        }
        for (const body of system.planets) {
            if (body.rings !== null) {
                ringedBodies.push(body);
            }
        }
        expect(models).toHaveLength(ringedBodies.length);
        expect(models).toHaveLength(5);
        expect(new Set(models.map((model) => model.id)).size).toBe(models.length);

        for (const model of models) {
            expect(parseAsteroidFieldModel(model.content)).toEqual(model.content);
            expect(model.placement.type).toBe("inFrame");
            const bodyId = model.placement.parentId;
            const body = ringedBodies.find((candidate) => candidate.id === bodyId);
            expect(body).toBeDefined();
            if (body === undefined || body.rings === null) {
                throw new Error("Expected ring-bearing body");
            }
            expect(model.id).toBe(getAsteroidFieldEntityId(body.id));
            expect(model.name).toBe(body.name);
            expect(model.content).toEqual({
                type: "asteroidField",
                seed: body.seed,
                innerRadius: body.rings.innerRadius,
                outerRadius: body.rings.outerRadius,
            });
            expect(model.placement.parentId).toBe(body.id);
        }
    });

    it("never duplicates an asteroid field for the same body", () => {
        const system = createFixtureSystem();
        const first = generateAsteroidFieldModels(system);
        const second = generateAsteroidFieldModels(system);

        expect(second).toEqual(first);
        expect(new Set(first.map((model) => model.placement.parentId)).size).toBe(first.length);

        const modelIds = new Set(system.planets.flatMap((planet) => [planet.id, getAsteroidFieldEntityId(planet.id)]));
        expect(modelIds.size).toBe(system.planets.length * 2);
    });
});
