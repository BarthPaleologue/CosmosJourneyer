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

import type { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { GameModuleApi } from "@/modules/gameModuleApi";
import type { I18nExtensionPoint } from "@/modules/i18n";
import type { EntityMissionGenerator } from "@/modules/missions";
import type { StarMapSystemInfoExtensionPoint } from "@/modules/starMapSystemInfo";

import type { ModuleAssetRegistry } from "./assets/moduleAssetRegistry";
import type { SystemEntityLoader } from "./systemEntity/systemEntityLoader";
import type { SystemEntityProcessors } from "./systemEntity/systemEntityProcessors";

type GameModuleBackend = {
    universe: UniverseBackend;
    encyclopaedia: EncyclopaediaGalacticaLocal;
};

/**
 * Creates the API through which game modules register authored universe content.
 * @param backend Services for universe content and discovery valuation.
 * @param systemEntityLoader Registry for entity content factories.
 * @param systemEntityProcessors Registries for entity runtime processors.
 * @param moduleAssetRegistry Registry for assets shared by game modules.
 * @param starMapSystemInfo Registry for system information supplied by modules.
 * @param missionGenerators Mission offers by target content type.
 * @param i18n Translation service owned by the game.
 * @returns API exposed to game modules during registration.
 */
export function createGameModuleApi(
    backend: Readonly<GameModuleBackend>,
    systemEntityLoader: SystemEntityLoader,
    systemEntityProcessors: SystemEntityProcessors,
    moduleAssetRegistry: ModuleAssetRegistry,
    starMapSystemInfo: StarMapSystemInfoExtensionPoint,
    missionGenerators: Map<string, EntityMissionGenerator>,
    i18n: I18nExtensionPoint,
): GameModuleApi {
    return {
        i18n,
        starMapSystemInfo,
        starSystems: {
            registerAuthored: (model) => {
                backend.universe.registerAuthoredSystem(model);
            },
        },
        assets: {
            registerContainer: (id, loader) => {
                moduleAssetRegistry.registerContainer(id, loader);
            },
        },
        systemEntities: {
            registerAuthored: (coordinates, models) => {
                backend.universe.registerAuthoredEntities(coordinates, models);
            },
            registerProcedural: (factory) => {
                backend.universe.registerProceduralEntities(factory);
            },
            registerContentFactory: (type, factory) => {
                systemEntityLoader.registerFactory(type, factory);
            },
            registerSpatialGeometry: (type, getGeometry) => {
                systemEntityProcessors.spatialGeometry.register(type, getGeometry);
            },
            registerGravitySource: (type, getSource) => {
                systemEntityProcessors.gravitySources.register(type, getSource);
            },
            registerUpdate: (type, update) => {
                systemEntityProcessors.registerUpdate(type, update);
            },
        },
        discovery: {
            systemEntities: {
                register: (type, discovery) => {
                    if (!systemEntityProcessors.spatialGeometry.has(type)) {
                        throw new Error(`Discoverable entity "${type}" requires spatial geometry`);
                    }
                    const { valueMultiplier, getCategory, scanRangeMultiplier } = discovery;
                    backend.encyclopaedia.registerDiscoveryValueMultiplier(type, valueMultiplier);
                    systemEntityProcessors.discoveryCategories.set(type, getCategory);
                    systemEntityProcessors.scannableObjects.register(type, (entity) => {
                        const object = systemEntityProcessors.getSystemObject(entity);
                        return object === null ? null : { ...object, scanRangeMultiplier };
                    });
                },
            },
        },
        music: {
            systemEntities: {
                register: (type, getMusics) => {
                    systemEntityProcessors.music.register(type, getMusics);
                },
            },
        },
        missions: {
            systemEntities: {
                register: (type, generate) => {
                    missionGenerators.set(type, generate);
                },
            },
        },
        targeting: {
            systemEntities: {
                register: (type, factory) => {
                    systemEntityProcessors.targeting.register(type, factory);
                },
            },
        },
        rendering: {
            shadows: {
                systemEntities: {
                    registerShadowCasters: (type, getShadowCasters) => {
                        systemEntityProcessors.shadowCasters.register(type, getShadowCasters);
                    },
                    registerSphereOccluders: (type, getSphereOccluders) => {
                        systemEntityProcessors.sphereOccluders.register(type, getSphereOccluders);
                    },
                },
            },
            lighting: {
                systemEntities: {
                    registerRegion: (type, getRegion) => {
                        systemEntityProcessors.lightingRegions.register(type, getRegion);
                    },
                },
            },
        },
        landingPad: {
            systemEntities: {
                register: (type, getLandingPadProvider) => {
                    systemEntityProcessors.landingPadProviders.register(type, getLandingPadProvider);
                },
            },
        },
    };
}
