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

import type { Meters } from "@cosmos-journeyer/physics";
import { meters } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import { Settings } from "@/settings";

/** Optical coefficients per RGB channel, in inverse meters. */
type RgbOpticalCoefficients = {
    r: number;
    g: number;
    b: number;
};

/**
 * Optical properties in meters and inverse meters.
 * Coefficients must be finite and nonnegative. Scale heights and ozone half-width must be positive.
 * Mie asymmetry must lie strictly inside (-1, 1) at shader precision.
 */
export type AtmosphereOptics = {
    /** Rayleigh scattering coefficients at sea level. */
    rayleighScatteringCoefficients: RgbOpticalCoefficients;
    /** Rayleigh scale height in meters: density falls as exp(-altitude / scaleHeight). */
    rayleighScaleHeight: Meters;
    /** Mie scattering coefficients at sea level. Used for in-scattering. */
    mieScatteringCoefficients: RgbOpticalCoefficients;
    /** Mie absorption coefficients at sea level. Contributes to extinction only. */
    mieAbsorptionCoefficients: RgbOpticalCoefficients;
    /** Mie scale height in meters. */
    mieScaleHeight: Meters;
    /** Mie phase function asymmetry factor g, strictly in (-1, 1). */
    mieAsymmetryFactor: number;
    /** Ozone absorption coefficients at the layer peak altitude. */
    ozoneAbsorptionCoefficients: RgbOpticalCoefficients;
    /** Altitude in meters of the ozone layer peak (center of the triangular profile). */
    ozoneLayerAltitude: Meters;
    /** Half-width in meters of the compact triangular ozone altitude profile. */
    ozoneLayerHalfWidth: Meters;
};

/**
 * Creates the default optical profile by scaling Hillaire's Earth profile.
 * Scale heights grow with thickness and coefficients scale inversely
 * so vertical optical depth is preserved.
 * @param atmosphereThickness - Thickness of the shell in meters.
 * @returns Optics with the default vertical optical depth.
 */
export function createDefaultAtmosphereOptics(atmosphereThickness: number): AtmosphereOptics {
    const scale = atmosphereThickness / Settings.EARTH_ATMOSPHERE_THICKNESS;
    const earth = hillaireEarthAtmosphereOptics;
    const scaleCoefficients = ({ r, g, b }: Readonly<RgbOpticalCoefficients>): RgbOpticalCoefficients => ({
        r: r / scale,
        g: g / scale,
        b: b / scale,
    });

    return {
        rayleighScatteringCoefficients: scaleCoefficients(earth.rayleighScatteringCoefficients),
        rayleighScaleHeight: meters(earth.rayleighScaleHeight * scale),
        mieScatteringCoefficients: scaleCoefficients(earth.mieScatteringCoefficients),
        mieAbsorptionCoefficients: scaleCoefficients(earth.mieAbsorptionCoefficients),
        mieScaleHeight: meters(earth.mieScaleHeight * scale),
        mieAsymmetryFactor: earth.mieAsymmetryFactor,
        ozoneAbsorptionCoefficients: scaleCoefficients(earth.ozoneAbsorptionCoefficients),
        ozoneLayerAltitude: meters(earth.ozoneLayerAltitude * scale),
        ozoneLayerHalfWidth: meters(earth.ozoneLayerHalfWidth * scale),
    };
}

/**
 * Earth atmosphere optics from Hillaire 2020, Table 1.
 * @see https://sebh.github.io/publications/egsr2020.pdf
 */
const hillaireEarthAtmosphereOptics: DeepReadonly<AtmosphereOptics> = {
    rayleighScatteringCoefficients: { r: 5.802e-6, g: 13.558e-6, b: 33.1e-6 },
    rayleighScaleHeight: meters(8e3),
    mieScatteringCoefficients: { r: 3.996e-6, g: 3.996e-6, b: 3.996e-6 },
    mieAbsorptionCoefficients: { r: 4.4e-6, g: 4.4e-6, b: 4.4e-6 },
    mieScaleHeight: meters(1.2e3),
    mieAsymmetryFactor: 0.8,
    ozoneAbsorptionCoefficients: { r: 0.65e-6, g: 1.881e-6, b: 0.085e-6 },
    ozoneLayerAltitude: meters(25e3),
    ozoneLayerHalfWidth: meters(15e3),
};
