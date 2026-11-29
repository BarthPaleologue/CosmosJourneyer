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
import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { Material } from "@babylonjs/core/Materials/material";
import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Scene } from "@babylonjs/core/scene";
import { EarthRadius } from "@cosmos-journeyer/physics";
import type { Meters, Seconds } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { GasPlanetModel } from "@cosmos-journeyer/universe-model";

import type { Textures } from "@/frontend/assets/textures";
import type { Cullable } from "@/frontend/helpers/cullable";
import { isSizeOnScreenEnough } from "@/frontend/helpers/isObjectVisibleOnScreen";
import { AtmosphereUniforms } from "@/frontend/postProcesses/atmosphere/atmosphereUniforms";
import type { RingsProceduralPatternLut } from "@/frontend/postProcesses/rings/ringsProceduralLut";
import { RingsUniforms } from "@/frontend/postProcesses/rings/ringsUniform";
import { AsteroidField } from "@/frontend/universe/asteroidFields/asteroidField";

import type { ItemPool } from "@/utils/itemPool";

import { Settings } from "@/settings";

import type { CelestialBodyBase } from "../../architecture/celestialBody";
import { GasPlanetProceduralMaterial } from "./gasPlanetProceduralMaterial";
import { createGasPlanetTextureMaterial } from "./gasPlanetTextureMaterial";

type GasPlanetSurface =
    | { readonly type: "procedural"; readonly proceduralMaterial: GasPlanetProceduralMaterial }
    | { readonly type: "texture"; readonly textureMaterial: Material };

export class GasPlanet implements CelestialBodyBase<"gasPlanet">, Cullable {
    readonly model: DeepReadonly<GasPlanetModel>;

    readonly type = "gasPlanet";

    private readonly mesh: Mesh;
    private readonly surface: GasPlanetSurface;

    readonly atmosphereUniforms: AtmosphereUniforms;

    readonly ringsUniforms: RingsUniforms | null;
    readonly asteroidField: AsteroidField | null;

    /**
     * Creates a gas-planet presentation with its atmosphere, surface, and rings.
     * @param model The model to create the planet from or a seed for the planet in [-1, 1]
     * @param textures - The textures used by the planet’s atmosphere and surface materials.
     * @param ringsLutPool - The shared pool of lookup textures used to render rings.
     * @param scene - The Babylon.js scene that owns the rendered meshes.
     */
    constructor(
        model: DeepReadonly<GasPlanetModel>,
        textures: Textures,
        ringsLutPool: ItemPool<RingsProceduralPatternLut>,
        scene: Scene,
    ) {
        this.model = model;

        this.mesh = MeshBuilder.CreateSphere(
            this.model.name,
            {
                diameter: this.model.radius * 2,
                segments: 64,
            },
            scene,
        );
        this.mesh.rotationQuaternion = Quaternion.Identity();

        if (this.model.colorPalette.type === "procedural") {
            this.surface = {
                type: "procedural",
                proceduralMaterial: new GasPlanetProceduralMaterial(
                    this.model.name,
                    this.model.seed,
                    this.model.colorPalette,
                    scene,
                ),
            };
        } else {
            this.surface = {
                type: "texture",
                textureMaterial: createGasPlanetTextureMaterial(
                    this.model.colorPalette.textureId,
                    textures.gasPlanet,
                    scene,
                ),
            };
        }

        this.mesh.material = this.getMaterial();

        const atmosphereThickness = Settings.EARTH_ATMOSPHERE_THICKNESS * Math.max(1, this.model.radius / EarthRadius);
        this.atmosphereUniforms = new AtmosphereUniforms(this.getBoundingRadius(), atmosphereThickness);

        if (this.model.rings !== null) {
            this.ringsUniforms = RingsUniforms.New(this.model.rings, textures, Settings.RINGS_FADE_OUT_DISTANCE, scene);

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
    }

    /**
     * Gets the surface material of the planet, procedural or texture-based.
     * @returns The Babylon material applied to the planet mesh.
     */
    getMaterial(): Material {
        return this.surface.type === "procedural"
            ? this.surface.proceduralMaterial.get()
            : this.surface.textureMaterial;
    }

    updateMaterial(stellarObjects: ReadonlyArray<DirectionalLight>, deltaSeconds: Seconds): void {
        if (this.surface.type === "procedural") {
            this.surface.proceduralMaterial.update(stellarObjects, deltaSeconds);
        }
    }

    public getRadius(): Meters {
        return this.model.radius;
    }

    public getBoundingRadius(): Meters {
        return this.model.radius;
    }

    public computeCulling(camera: Camera): void {
        this.mesh.setEnabled(isSizeOnScreenEnough(this, camera));
    }

    public dispose(ringsLutPool: ItemPool<RingsProceduralPatternLut>): void {
        this.mesh.dispose();
        this.getMaterial().dispose();
        this.asteroidField?.dispose();
        this.ringsUniforms?.dispose(ringsLutPool);
    }

    getTransform(): TransformNode {
        return this.mesh;
    }
}
