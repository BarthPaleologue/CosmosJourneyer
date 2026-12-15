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

import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes";
import { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import { PhysicsShapeSphere } from "@babylonjs/core/Physics/v2/physicsShape";
import type { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import type { Meters } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { TelluricPlanetModel, TelluricSatelliteModel } from "@cosmos-journeyer/universe-model";

import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import type { Cullable } from "@/frontend/helpers/cullable";
import { AtmosphereUniforms } from "@/frontend/postProcesses/atmosphere/atmosphereUniforms";
import type { CloudsLut } from "@/frontend/postProcesses/clouds/cloudsLut";
import { CloudsUniforms } from "@/frontend/postProcesses/clouds/cloudsUniforms";
import { OceanUniforms } from "@/frontend/postProcesses/ocean/oceanUniforms";
import type { RingsProceduralPatternLut } from "@/frontend/postProcesses/rings/ringsProceduralLut";
import { RingsUniforms } from "@/frontend/postProcesses/rings/ringsUniform";
import { AsteroidField } from "@/frontend/universe/asteroidFields/asteroidField";

import type { ItemPool } from "@/utils/itemPool";

import { CollisionMask, Settings } from "@/settings";

import type { CelestialBodyBase } from "../../architecture/celestialBody";
import { TelluricPlanetMaterial } from "./telluricPlanetMaterial";
import type { ScatteringSystem } from "./terrain/chunks/scatteringSystem";
import { SphericalHeightFieldTerrain } from "./terrain/sphericalHeightFieldTerrain";
import type { ITerrainSystem } from "./terrain/system/terrainSystem";

export class TelluricPlanet implements CelestialBodyBase<"telluricPlanet" | "telluricSatellite">, Cullable {
    readonly model: DeepReadonly<TelluricPlanetModel | TelluricSatelliteModel>;

    readonly type: "telluricPlanet" | "telluricSatellite";

    readonly material: TelluricPlanetMaterial;

    readonly terrain: SphericalHeightFieldTerrain;

    readonly aggregate: PhysicsAggregate;

    readonly atmosphereUniforms: AtmosphereUniforms | null;

    readonly oceanUniforms: OceanUniforms | null;

    readonly ringsUniforms: RingsUniforms | null;
    readonly asteroidField: AsteroidField | null;

    readonly cloudsUniforms: CloudsUniforms | null;

    /**
     * Creates a solid planet presentation with generated terrain and atmosphere.
     * @param model The model to build the planet or a seed for the planet in [-1, 1]
     * @param assets - The loaded terrain, vegetation, and surface assets used by the planet.
     * @param scene - The Babylon.js scene that owns the planet meshes and terrain.
     */
    constructor(
        model: DeepReadonly<TelluricPlanetModel | TelluricSatelliteModel>,
        assets: RenderingAssets,
        scene: Scene,
    ) {
        this.model = model;

        this.type = model.type;

        const physicsShape = new PhysicsShapeSphere(Vector3.Zero(), this.getBoundingRadius(), scene);
        physicsShape.filterMembershipMask = CollisionMask.ENVIRONMENT;
        physicsShape.filterCollideMask = CollisionMask.SURFACE_QUERY;
        if (model.ocean !== null) {
            physicsShape.filterMembershipMask |= CollisionMask.WATER;
        }

        this.material = new TelluricPlanetMaterial(
            this.model,
            {
                grass: assets.textures.terrains.grass,
                rock: assets.textures.terrains.rock,
                sand: assets.textures.terrains.sand,
                snow: assets.textures.terrains.snow,
                noise: assets.textures.noises.seamlessPerlin,
            },
            scene,
        );

        this.terrain = new SphericalHeightFieldTerrain(this.model, this.material.get(), scene);

        this.aggregate = new PhysicsAggregate(this.getTransform(), physicsShape, { mass: 0 }, scene);
        this.aggregate.body.setMassProperties({ inertia: Vector3.Zero(), mass: 0 });
        this.aggregate.body.disablePreStep = false;

        if (this.model.atmosphere !== null) {
            this.atmosphereUniforms = new AtmosphereUniforms(
                this.getBoundingRadius(),
                this.model.mass,
                // eslint-disable-next-line @typescript-eslint/no-deprecated -- Atmosphere rendering still consumes legacy model temperatures.
                this.model.temperature.max,
                this.model.atmosphere,
            );
        } else {
            this.atmosphereUniforms = null;
        }

        if (this.model.ocean !== null) {
            this.oceanUniforms = new OceanUniforms(this.getRadius(), this.model.ocean.depth, assets.textures.water);
        } else {
            this.oceanUniforms = null;
        }

        if (this.model.type === "telluricPlanet" && this.model.rings !== null) {
            this.ringsUniforms = RingsUniforms.New(
                this.model.rings,
                assets.textures,
                Settings.RINGS_FADE_OUT_DISTANCE,
                scene,
            );

            this.asteroidField = new AsteroidField(
                this.model.seed,
                this.getTransform(),
                this.model.rings.innerRadius,
                this.model.rings.outerRadius,
                scene,
            );
        } else {
            this.ringsUniforms = null;
            this.asteroidField = null;
        }

        if (this.model.clouds !== null) {
            this.cloudsUniforms = new CloudsUniforms(this.model.clouds, assets.textures.pools.cloudsLut, scene);
        } else {
            this.cloudsUniforms = null;
        }
    }

    getTransform(): TransformNode {
        return this.terrain.getTransform();
    }

    getCloudsUniforms(): CloudsUniforms | null {
        return this.cloudsUniforms;
    }

    /**
     * Splits or merges this face’s terrain quad tree to match the observer’s level of detail.
     * @param camera - The active camera whose position determines terrain detail.
     * @param terrainSystem - The terrain worker system that creates and retires terrain chunks.
     * @param scatteringSystem - The atmosphere-scattering system used to update terrain shading.
     */
    public updateLOD(camera: Camera, terrainSystem: ITerrainSystem, scatteringSystem: ScatteringSystem): void {
        this.terrain.updateLOD(camera, terrainSystem, scatteringSystem);
    }

    public getRadius(): Meters {
        return this.model.radius;
    }

    public getBoundingRadius(): Meters {
        return meters(this.getRadius() + (this.model.ocean?.depth ?? 0));
    }

    public computeCulling(camera: Camera): void {
        this.terrain.computeCulling(camera);
    }

    public dispose(ringsLutPool: ItemPool<RingsProceduralPatternLut>, cloudsLutPool: ItemPool<CloudsLut>): void {
        this.cloudsUniforms?.dispose(cloudsLutPool);
        this.ringsUniforms?.dispose(ringsLutPool);

        this.material.dispose();
        this.aggregate.dispose();
        this.terrain.dispose();
        this.asteroidField?.dispose();
    }
}
