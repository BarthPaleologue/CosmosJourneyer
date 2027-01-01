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

import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Seconds } from "@cosmos-journeyer/physics";
import type { TFunction } from "i18next";

import type { Musics } from "../assets/audio/musics";
import type { SystemEntityMusicContext } from "../audio/musicSystem";
import type { ClusteredLightingRegion } from "../helpers/clusteredLightingSystem";
import type { Target } from "../targeting/target";
import type { HasBoundingSphere } from "../universe/architecture/hasBoundingSphere";
import type { Transformable } from "../universe/architecture/transformable";
import type { GravitySource } from "../universe/gravitySystem";
import type { LandingPadProvider } from "../universe/orbitalFacility/landingPadProvider";
import type { ScannableObject, SpatialGeometry, SystemObject } from "../universe/systemObject";
import type { SystemView } from "../universe/systemView";
import type { AnySystemContentType, SystemEntity } from "./systemEntity";
import { SystemEntityProcessorRegistry } from "./systemEntityProcessor";
import type { SystemEntityProcessor } from "./systemEntityProcessor";

export type SystemEntityUpdateContext = {
    camera: Camera;
    observerPosition: Vector3;
    deltaSeconds: Seconds;
    system: SystemView;
};

export class SystemEntityProcessors {
    readonly spatialGeometry: SystemEntityProcessorRegistry<void, SpatialGeometry | null>;
    readonly gravitySources: SystemEntityProcessorRegistry<void, GravitySource | null>;
    readonly scannableObjects: SystemEntityProcessorRegistry<void, ScannableObject | null>;
    readonly discoveryCategories = new Map<string, (t: TFunction) => string>();
    readonly targeting: SystemEntityProcessorRegistry<void, Array<Target>>;
    readonly music: SystemEntityProcessorRegistry<SystemEntityMusicContext, Array<keyof Musics>>;
    private readonly update: SystemEntityProcessorRegistry<SystemEntityUpdateContext, void>;
    readonly shadowCasters: SystemEntityProcessorRegistry<void, Array<TransformNode>>;
    readonly sphereOccluders: SystemEntityProcessorRegistry<void, Array<Transformable & HasBoundingSphere>>;
    readonly landingPadProviders: SystemEntityProcessorRegistry<void, LandingPadProvider | null>;
    readonly lightingRegions: SystemEntityProcessorRegistry<void, ClusteredLightingRegion | null>;

    constructor() {
        this.spatialGeometry = new SystemEntityProcessorRegistry(() => null);
        this.gravitySources = new SystemEntityProcessorRegistry(() => null);
        this.scannableObjects = new SystemEntityProcessorRegistry(() => null);
        this.targeting = new SystemEntityProcessorRegistry(() => []);
        this.music = new SystemEntityProcessorRegistry(() => []);
        this.update = new SystemEntityProcessorRegistry(() => {
            // Only entity types with a registered processor need an update.
        });
        this.shadowCasters = new SystemEntityProcessorRegistry(() => []);
        this.sphereOccluders = new SystemEntityProcessorRegistry(() => []);
        this.landingPadProviders = new SystemEntityProcessorRegistry(() => null);
        this.lightingRegions = new SystemEntityProcessorRegistry(() => null);
    }

    getSystemObject(entity: SystemEntity): SystemObject | null {
        const geometry = this.spatialGeometry.dispatch(entity);
        if (geometry === null) {
            return null;
        }
        return {
            id: entity.model.id,
            name: entity.model.name,
            getTransform: () => geometry.getTransform(),
            getBoundingRadius: () => geometry.getBoundingRadius(),
        };
    }

    registerUpdate<T extends AnySystemContentType>(
        type: T,
        update: SystemEntityProcessor<T, SystemEntityUpdateContext, void>,
    ) {
        this.update.register(type, update);
    }

    updateEntities(entities: Iterable<SystemEntity>, context: SystemEntityUpdateContext) {
        for (const entity of entities) {
            this.update.dispatch(entity, context);
        }
    }

    dispose() {
        this.spatialGeometry.dispose();
        this.gravitySources.dispose();
        this.scannableObjects.dispose();
        this.discoveryCategories.clear();
        this.targeting.dispose();
        this.music.dispose();
        this.update.dispose();
        this.shadowCasters.dispose();
        this.sphereOccluders.dispose();
        this.landingPadProviders.dispose();
        this.lightingRegions.dispose();
    }
}
