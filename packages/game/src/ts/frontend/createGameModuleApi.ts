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

import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { GameModuleApi } from "@/modules/gameModuleApi";
import type { I18nExtensionPoint } from "@/modules/i18n";
import type { MissionsExtensionPoint } from "@/modules/missions";
import type { StarMapSystemInfoExtensionPoint } from "@/modules/starMapSystemInfo";

import type { ModuleAssetRegistry } from "./assets/moduleAssetRegistry";
import type { SystemEntityLoader } from "./systemEntity/systemEntityLoader";
import type { SystemEntityProcessors } from "./systemEntity/systemEntityProcessors";

/**
 * Creates the API through which game modules register authored universe content.
 * @param universeBackend Backend that stores authored star systems and entities.
 * @param systemEntityLoader Registry for entity content factories.
 * @param systemEntityProcessors Registries for entity runtime processors.
 * @param moduleAssetRegistry Registry for assets shared by game modules.
 * @param starMapSystemInfo Registry for system information supplied by modules.
 * @param i18n Translation service owned by the game.
 * @param missions Mission service owned by the game.
 * @returns API exposed to game modules during registration.
 */
export function createGameModuleApi(
    universeBackend: UniverseBackend,
    systemEntityLoader: SystemEntityLoader,
    systemEntityProcessors: SystemEntityProcessors,
    moduleAssetRegistry: ModuleAssetRegistry,
    starMapSystemInfo: StarMapSystemInfoExtensionPoint,
    i18n: I18nExtensionPoint,
    missions: MissionsExtensionPoint,
): GameModuleApi {
    return {
        i18n,
        starMapSystemInfo,
        missions: {
            registerNodeType: (type, registration) => {
                missions.registerNodeType(type, registration);
            },
            unregisterNodeType: (type) => {
                missions.unregisterNodeType(type);
            },
            registerType: (type, descriptor) => {
                missions.registerType(type, descriptor);
            },
            unregisterType: (type) => {
                missions.unregisterType(type);
            },
            registerProvider: (id, provider) => {
                missions.registerProvider(id, provider);
            },
            unregisterProvider: (id) => {
                missions.unregisterProvider(id);
            },
        },
        starSystems: {
            registerAuthored: (model) => {
                universeBackend.registerAuthoredSystem(model);
            },
        },
        assets: {
            registerContainer: (id, loader) => {
                moduleAssetRegistry.registerContainer(id, loader);
            },
        },
        systemEntities: {
            registerAuthored: (coordinates, models) => {
                universeBackend.registerAuthoredEntities(coordinates, models);
            },
            registerProcedural: (factory) => {
                universeBackend.registerProceduralEntities(factory);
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
            registerDiscovery: (type, getObject) => {
                systemEntityProcessors.discovery.register(type, getObject);
            },
            registerUpdate: (type, update) => {
                systemEntityProcessors.registerUpdate(type, update);
            },
            registerWarpInfluence: (type, getInfluences) => {
                systemEntityProcessors.warpInfluences.register(type, getInfluences);
            },
            registerRingVolume: (type, getVolumes) => {
                systemEntityProcessors.ringVolumes.register(type, getVolumes);
            },
        },
        music: {
            systemEntities: {
                register: (type, getMusics) => {
                    systemEntityProcessors.music.register(type, getMusics);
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
