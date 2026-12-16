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

import { lightYears, meters } from "@cosmos-journeyer/physics";
import type { Meters } from "@cosmos-journeyer/physics";
import { centeredRand, getRngFromSeed, uniformRandBool } from "@cosmos-journeyer/random";
import { ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import { SeedHalfRange } from "@cosmos-journeyer/universe-generation";
import { createOrbitalObjectId, serializeStarSystemCoordinates } from "@cosmos-journeyer/universe-model";
import type { PlanetModel } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import type { SystemEntityModel } from "@/backend/systemEntity/systemEntityModel";

import { makeSystemContentType } from "@/frontend/systemEntity/systemEntity";
import { TargetType } from "@/frontend/targeting/target";
import type { Target } from "@/frontend/targeting/target";
import { createTargetContact, TargetAcquisition } from "@/frontend/targeting/targetContact";
import type { TargetContribution } from "@/frontend/targeting/targetContact";
import type { TargetCursorAppearance, TargetCursorPresentationFactory } from "@/frontend/targeting/targetCursor";
import { createLandingPadTargetContribution } from "@/frontend/ui/targeting/landingPadTarget";

import { hashString } from "@/utils/hash";
import type { Vector3Like } from "@/utils/types";

import type { SpaceElevatorClimber } from "@/modules/orbitalFacilities/assets/climber/spaceElevatorClimber";
import type { LandingBay } from "@/modules/orbitalFacilities/assets/landingBay/landingBay";
import { Settings } from "@/settings";

import type { GameModule } from "../gameModule";
import type { GameModuleApi } from "../gameModuleApi";
import enUS from "./locales/en-US.json";
import frFR from "./locales/fr-FR.json";
import { generateSpaceElevatorModel } from "./proceduralGeneration/spaceElevatorModelGenerator";
import { generateSpaceStationModel } from "./proceduralGeneration/spaceStationModelGenerator";
import { SpaceElevator } from "./spaceElevator";
import type { SpaceElevatorModel } from "./spaceElevatorModel";
import { SpaceStation } from "./spaceStation";
import type { SpaceStationModel } from "./spaceStationModel";

const id = "orbital-facilities";

export const OrbitalFacilitiesModule: GameModule = {
    id,
    setup: (api): void => {
        const t = api.i18n.registerLocales(id, { "en-US": enUS, "fr-FR": frFR });
        api.starMapSystemInfo.register(({ entities }) => {
            const inhabited = entities.some(
                (entity) => entity.content.type === "spaceStation" || entity.content.type === "spaceElevator",
            );
            return t(inhabited ? "inhabited" : "uninhabited");
        });

        setupSpaceStation(api, t);
        setupSpaceElevator(api, t);

        api.systemEntities.registerProcedural(({ system, galacticPosition, origin }) => {
            const isCivilized = isSystemInHumanBubble(galacticPosition);
            if (origin === "authored" || !isCivilized) {
                return [];
            }

            const rng = getRngFromSeed(hashString(`${id}/${serializeStarSystemCoordinates(system.coordinates)}`));
            const orbitalFacilities: Array<SystemEntityModel> = [];

            const planets = system.planets;
            const planetCount = planets.length;

            const planetToScore = new Map<DeepReadonly<PlanetModel>, number>();

            for (const planet of planets) {
                let score = 0;
                const nbMoons = system.satellites.filter((satellite) =>
                    satellite.orbit.parentIds.includes(planet.id),
                ).length;
                score += nbMoons;
                score += planet.rings !== null ? 2 : 0;

                planetToScore.set(planet, score);
            }

            const sortedPlanets = planets.toSorted((planetA, planetB) => {
                const scoreA = planetToScore.get(planetA) ?? 0;
                const scoreB = planetToScore.get(planetB) ?? 0;
                return scoreB - scoreA;
            });

            const nbStations = Math.min(planetCount, Math.max(1, rng(77) * Math.floor(planetCount / 2)));

            const planetsWithStations = sortedPlanets.slice(0, nbStations);

            for (const planet of planetsWithStations) {
                const spaceStationSeed = centeredRand(rng, 2_000 + orbitalFacilities.length) * SeedHalfRange;

                if (
                    uniformRandBool(0.5, rng, 657) && // 50% chance of having a space elevator
                    planet.type === "telluricPlanet" && // space elevators can't be built on gas giants yet
                    planet.rings === null // can't have rings because the tether would be at risk
                ) {
                    const spaceElevatorModel = generateSpaceElevatorModel(
                        createOrbitalObjectId([planet.id], "spaceElevator", 0),
                        spaceStationSeed,
                        planet,
                        system,
                    );
                    orbitalFacilities.push(spaceElevatorModel);
                } else {
                    const spaceStationModel = generateSpaceStationModel(
                        createOrbitalObjectId([planet.id], "spaceStation", 0),
                        spaceStationSeed,
                        planet,
                        system,
                    );
                    orbitalFacilities.push(spaceStationModel);
                }
            }

            return orbitalFacilities;
        });
    },
};

/**
 * @param api Module registration API.
 * @param t Module translator.
 */
function setupSpaceStation(api: GameModuleApi, t: TFunction) {
    const { systemEntities, landingPad, rendering, targeting, music } = api;
    const type = makeSystemContentType<SpaceStationModel, SpaceStation>("spaceStation");

    systemEntities.registerSpatialGeometry(type, (entity) => entity.content);

    systemEntities.registerContentFactory(type, (model, { assets, scene }) =>
        ok(new SpaceStation(model, assets, scene)),
    );

    systemEntities.registerUpdate(type, (entity, { observerPosition, deltaSeconds, camera }) => {
        entity.content.update(observerPosition, deltaSeconds);
        entity.content.computeCulling(camera);
    });

    landingPad.systemEntities.register(type, (spaceStation) => spaceStation.content.getLandingPadProvider());

    rendering.lighting.systemEntities.registerRegion(type, (station) => station.content);

    const facilityCursorPresentation = createCursorPresentationFactory(
        t("spaceStation"),
        { shape: "rotated", minSize: 3, maxSize: 0 },
        (target) => meters(target.getBoundingRadius() * 6),
    );
    const landingBayCursorPresentation = createCursorPresentationFactory(
        t("landingBay"),
        { shape: "rotated", minSize: 2, maxSize: 0 },
        () => meters(8000),
    );

    targeting.systemEntities.register(type, (station) => {
        const out: Array<TargetContribution> = [
            createTargetContact(
                {
                    type: TargetType.CUSTOM,
                    getTransform: () => station.content.getTransform(),
                    getBoundingRadius: () => station.content.getBoundingRadius(),
                    properName: station.model.name,
                },
                TargetAcquisition.KNOWN,
                { createCursorPresentation: facilityCursorPresentation },
            ),
        ];

        const landingBays = station.content.getLandingBays();
        out.push(...landingBays.map((bay) => createLandingBayContribution(bay, landingBayCursorPresentation)));

        const landingPads = station.content.getLandingPadProvider().getLandingPads();
        out.push(...landingPads.map((pad) => createLandingPadTargetContribution(pad)));

        return out;
    });

    music.systemEntities.register(type, (entity, { distance }) => {
        return distance < entity.content.getBoundingRadius() * 10 ? ["equatorialComplex"] : [];
    });
}

/**
 * @param api Module registration API.
 * @param t Module translator.
 */
function setupSpaceElevator(api: GameModuleApi, t: TFunction) {
    const { systemEntities, landingPad, rendering, targeting, music } = api;
    const type = makeSystemContentType<SpaceElevatorModel, SpaceElevator>("spaceElevator");

    systemEntities.registerSpatialGeometry(type, (entity) => entity.content);

    systemEntities.registerContentFactory(type, (model, { assets, scene }) =>
        ok(new SpaceElevator(model.name, model.content, assets, scene)),
    );

    systemEntities.registerUpdate(type, (entity, { observerPosition, deltaSeconds, camera }) => {
        entity.content.update(observerPosition, deltaSeconds);
        entity.content.computeCulling(camera);
    });

    landingPad.systemEntities.register(type, (spaceElevator) => spaceElevator.content.getLandingPadProvider());

    rendering.lighting.systemEntities.registerRegion(type, (elevator) => elevator.content);

    const facilityCursorPresentation = createCursorPresentationFactory(
        t("spaceElevator"),
        { shape: "rotated", minSize: 3, maxSize: 0 },
        (target) => meters(target.getBoundingRadius() * 6),
    );
    const landingBayCursorPresentation = createCursorPresentationFactory(
        t("landingBay"),
        { shape: "rotated", minSize: 2, maxSize: 0 },
        () => meters(8000),
    );
    const climberCursorPresentation = createCursorPresentationFactory(
        t("spaceElevatorClimber"),
        { shape: "rotated", minSize: 3, maxSize: 0 },
        (target) => meters(target.getBoundingRadius() * 7),
    );

    targeting.systemEntities.register(type, (elevator) => {
        const out: Array<TargetContribution> = [
            createTargetContact(
                {
                    type: TargetType.CUSTOM,
                    getTransform: () => elevator.content.getTransform(),
                    getBoundingRadius: () => elevator.content.getBoundingRadius(),
                    properName: elevator.model.name,
                },
                TargetAcquisition.KNOWN,
                { createCursorPresentation: facilityCursorPresentation },
            ),
        ];

        const landingBays = elevator.content.getLandingBays();
        out.push(...landingBays.map((bay) => createLandingBayContribution(bay, landingBayCursorPresentation)));

        out.push(createClimberContribution(elevator.content.getClimber(), climberCursorPresentation));

        const landingPads = elevator.content.getLandingPadProvider().getLandingPads();
        out.push(...landingPads.map((pad) => createLandingPadTargetContribution(pad)));

        return out;
    });

    music.systemEntities.register(type, (entity, { distance }) => {
        return distance < entity.content.getBoundingRadius() * 10 ? ["equatorialComplex"] : [];
    });
}

/**
 * @param typeName Localized target type label.
 * @param appearance Cursor shape and size limits.
 * @param getMinDistance Proximity fade distance function.
 * @returns Cursor presentation factory bound to the module's translated label.
 */
function createCursorPresentationFactory(
    typeName: string,
    appearance: TargetCursorAppearance,
    getMinDistance: (target: Target) => Meters,
): TargetCursorPresentationFactory {
    return (target) => ({
        displayName: target.properName ?? typeName,
        typeName,
        appearance,
        getMinDistance,
    });
}

/**
 * @param systemPosition Galactic position of the system, in light-years.
 * @returns Whether facilities may be procedurally generated here.
 */
function isSystemInHumanBubble(systemPosition: Readonly<Vector3Like>): boolean {
    const distanceToSolLy = lightYears(Math.hypot(systemPosition.x, systemPosition.y, systemPosition.z));

    return distanceToSolLy < Settings.HUMAN_BUBBLE_RADIUS_LY;
}

/**
 * @param landingBay Bay represented by the target.
 * @param createCursorPresentation Cursor presentation factory for the bay.
 * @returns Bay approach contribution.
 */
function createLandingBayContribution(
    landingBay: LandingBay,
    createCursorPresentation: TargetCursorPresentationFactory,
): TargetContribution {
    return createTargetContact(
        {
            getTransform: () => landingBay.getTransform(),
            getBoundingRadius: () => landingBay.getBoundingRadius(),
            type: TargetType.CUSTOM,
        },
        TargetAcquisition.SENSOR,
        { createCursorPresentation },
    );
}

/**
 * @param climber Climber represented by the target.
 * @param createCursorPresentation Cursor presentation factory for the climber.
 * @returns Climber tracking contribution.
 */
function createClimberContribution(
    climber: SpaceElevatorClimber,
    createCursorPresentation: TargetCursorPresentationFactory,
): TargetContribution {
    return createTargetContact(
        {
            getTransform: () => climber.getTransform(),
            getBoundingRadius: () => climber.getBoundingRadius(),
            type: TargetType.CUSTOM,
        },
        TargetAcquisition.SENSOR,
        { createCursorPresentation },
    );
}
