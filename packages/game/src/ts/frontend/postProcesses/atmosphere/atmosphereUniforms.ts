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

import type { Effect } from "@babylonjs/core/Materials/effect";
import type { ProceduralTexture } from "@babylonjs/core/Materials/Textures/Procedurals/proceduralTexture";
import type { Meters } from "@cosmos-journeyer/physics";
import { meters } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import { createDefaultAtmosphereOptics } from "@/frontend/postProcesses/atmosphere/atmosphereOptics";
import type { AtmosphereOptics } from "@/frontend/postProcesses/atmosphere/atmosphereOptics";

const AtmosphereUniformNames = {
    ATMOSPHERE_RADIUS: "atmosphere_radius",
    ATMOSPHERE_RAYLEIGH_HEIGHT: "atmosphere_rayleighHeight",
    ATMOSPHERE_RAYLEIGH_COEFFS: "atmosphere_rayleighCoeffs",
    ATMOSPHERE_MIE_HEIGHT: "atmosphere_mieHeight",
    ATMOSPHERE_MIE_COEFFS: "atmosphere_mieCoeffs",
    ATMOSPHERE_MIE_ABSORPTION_COEFFS: "atmosphere_mieAbsorptionCoeffs",
    ATMOSPHERE_MIE_ASYMMETRY: "atmosphere_mieAsymmetry",
    ATMOSPHERE_OZONE_HEIGHT: "atmosphere_ozoneHeight",
    ATMOSPHERE_OZONE_COEFFS: "atmosphere_ozoneCoeffs",
    ATMOSPHERE_OZONE_HALF_WIDTH: "atmosphere_ozoneHalfWidth",
    ATMOSPHERE_SUN_INTENSITY: "atmosphere_sunIntensity",
};

export class AtmosphereUniforms {
    readonly optics: DeepReadonly<AtmosphereOptics>;

    /**
     * Radius of the atmosphere in meters (planetBoundingRadius + atmosphereThickness).
     */
    readonly atmosphereRadius: Meters;

    /** Display gain for in-scattered light. */
    lightIntensity: number;

    constructor(planetBoundingRadius: number, atmosphereThickness: number) {
        this.atmosphereRadius = meters(planetBoundingRadius + atmosphereThickness);
        this.optics = createDefaultAtmosphereOptics(atmosphereThickness);
        this.lightIntensity = 10;
    }

    /**
     * @param texture - Procedural texture that bakes stellar transmittance.
     */
    setTransmittanceLutUniforms(texture: ProceduralTexture): void {
        this.setMediumUniforms(texture);
    }

    /**
     * @param effect - Effect that integrates scattering along the camera ray.
     */
    setScatteringUniforms(effect: Effect): void {
        this.setMediumUniforms(effect);
        effect.setFloat(AtmosphereUniformNames.ATMOSPHERE_MIE_ASYMMETRY, this.optics.mieAsymmetryFactor);
        effect.setFloat(AtmosphereUniformNames.ATMOSPHERE_SUN_INTENSITY, this.lightIntensity);
    }

    getUniformNames(): Array<string> {
        return Object.values(AtmosphereUniformNames);
    }

    /**
     * @param target - Shader receiving the shared optical medium.
     */
    private setMediumUniforms(target: Effect | ProceduralTexture): void {
        const optics = this.optics;
        target.setFloat(AtmosphereUniformNames.ATMOSPHERE_RADIUS, this.atmosphereRadius);
        target.setFloat(AtmosphereUniformNames.ATMOSPHERE_RAYLEIGH_HEIGHT, optics.rayleighScaleHeight);
        target.setColor3(AtmosphereUniformNames.ATMOSPHERE_RAYLEIGH_COEFFS, optics.rayleighScatteringCoefficients);
        target.setFloat(AtmosphereUniformNames.ATMOSPHERE_MIE_HEIGHT, optics.mieScaleHeight);
        target.setColor3(AtmosphereUniformNames.ATMOSPHERE_MIE_COEFFS, optics.mieScatteringCoefficients);
        target.setColor3(AtmosphereUniformNames.ATMOSPHERE_MIE_ABSORPTION_COEFFS, optics.mieAbsorptionCoefficients);
        target.setFloat(AtmosphereUniformNames.ATMOSPHERE_OZONE_HEIGHT, optics.ozoneLayerAltitude);
        target.setColor3(AtmosphereUniformNames.ATMOSPHERE_OZONE_COEFFS, optics.ozoneAbsorptionCoefficients);
        target.setFloat(AtmosphereUniformNames.ATMOSPHERE_OZONE_HALF_WIDTH, optics.ozoneLayerHalfWidth);
    }
}
