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

import { Constants } from "@babylonjs/core/Engines/constants";
import { Effect } from "@babylonjs/core/Materials/effect";
import { ProceduralTexture } from "@babylonjs/core/Materials/Textures/Procedurals/proceduralTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Vector2 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { Meters } from "@cosmos-journeyer/physics";

import type { AtmosphereUniforms } from "@/frontend/postProcesses/atmosphere/atmosphereUniforms";

import atmosphereTransmittanceLutFragment from "@shaders/textures/atmosphereTransmittanceLut.glsl";

/**
 * Dimensions of the transmittance lookup texture in texels.
 * Width encodes the ray distance parameter, height encodes the altitude
 * parameter of the Bruneton parameterization used by the generation shader.
 */
const ATMOSPHERE_TRANSMITTANCE_LUT_SIZE = { width: 256, height: 64 } as const;

export class AtmosphereTransmittanceLut {
    private readonly lut: ProceduralTexture;

    private hasGeneratedTexture = false;

    constructor(scene: Scene, atmosphereUniforms: AtmosphereUniforms, planetRadius: Meters) {
        Effect.ShadersStore["atmosphereTransmittanceLutFragmentShader"] ??= atmosphereTransmittanceLutFragment;

        this.lut = new ProceduralTexture(
            "atmosphereTransmittanceLut",
            ATMOSPHERE_TRANSMITTANCE_LUT_SIZE,
            "atmosphereTransmittanceLut",
            scene,
            {
                samplingMode: Texture.BILINEAR_SAMPLINGMODE,
                useSRGBBuffer: false,
            },
            false,
            false,
            Constants.TEXTURETYPE_HALF_FLOAT,
        );

        this.lut.gammaSpace = false;
        this.lut.wrapU = Texture.CLAMP_ADDRESSMODE;
        this.lut.wrapV = Texture.CLAMP_ADDRESSMODE;
        this.lut.refreshRate = 0;

        atmosphereUniforms.setTransmittanceLutUniforms(this.lut);
        this.lut.setFloat("object_radius", planetRadius);
        this.lut.setVector2(
            "atmosphere_transmittanceLutSize",
            new Vector2(ATMOSPHERE_TRANSMITTANCE_LUT_SIZE.width, ATMOSPHERE_TRANSMITTANCE_LUT_SIZE.height),
        );

        this.lut.onGeneratedObservable.addOnce(() => {
            this.hasGeneratedTexture = true;
        });
    }

    /** @returns The transmittance texture after its first render. */
    getGeneratedTexture(): Texture | null {
        return this.hasGeneratedTexture ? this.lut : null;
    }

    dispose(): void {
        this.lut.dispose();
    }
}
