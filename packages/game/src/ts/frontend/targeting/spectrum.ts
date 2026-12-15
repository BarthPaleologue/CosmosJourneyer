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

import { meters, quantity, watts } from "@cosmos-journeyer/physics";
import type { Meters, Quantity, Watts } from "@cosmos-journeyer/physics";

/** Isotropic emitted power per unit wavelength, in watts per meter. */
export type SpectralPowerDensity = Quantity<"W/m">;

/**
 * Electromagnetic emission spectrum of a target.
 * @param wavelength Wavelength in meters.
 * @returns Isotropic spectral power density at the requested wavelength.
 */
export type ElectromagneticSpectrum = (wavelength: Meters) => SpectralPowerDensity;

export type SpectralBand = {
    readonly min: Meters;
    readonly max: Meters;
};

/** Human-visible electromagnetic band, from 400 nm to 800 nm. */
export const VisibleBand: SpectralBand = {
    min: meters(400e-9),
    max: meters(800e-9),
};

/** Radio and microwave observation band, from 1 mm to 1 km. */
export const RadioBand: SpectralBand = {
    min: meters(1e-3),
    max: meters(1e3),
};

const IntegrationSamples = 128;

/**
 * Integrates a spectral power density over a wavelength band.
 * The logarithmic sampling keeps wide bands such as radio practical while remaining exact for flat spectra.
 * @param spectrum Spectrum to integrate.
 * @param band Wavelength interval to integrate over.
 * @returns Total isotropic emitted power in the band.
 */
export function integrateSpectralPower(spectrum: ElectromagneticSpectrum, band: SpectralBand): Watts {
    if (band.max <= band.min) {
        return watts(0);
    }

    const ratio = band.max / band.min;
    const logarithmicStep = Math.log(ratio) / IntegrationSamples;
    let power = 0;
    for (let sampleIndex = 0; sampleIndex < IntegrationSamples; sampleIndex++) {
        const lower = band.min * Math.exp(sampleIndex * logarithmicStep);
        const upper = band.min * Math.exp((sampleIndex + 1) * logarithmicStep);
        const midpoint = meters(Math.sqrt(lower * upper));
        power += spectrum(midpoint) * (upper - lower);
    }

    return watts(power);
}

/**
 * Creates a band-limited uniform spectrum that emits the given power across a band and nothing outside it.
 * @param power Total isotropic emitted power inside the band.
 * @param band Band over which the power is spread.
 * @returns Spectrum with constant spectral power density inside the band and zero outside.
 */
export function createFlatSpectrum(power: Watts, band: SpectralBand): ElectromagneticSpectrum {
    const width = band.max - band.min;
    if (width <= 0) {
        throw new Error("Cannot create a spectrum over an empty wavelength band");
    }

    const spectralPowerDensity = quantity<"W/m">(power / width);
    const emptyDensity = quantity<"W/m">(0);
    return (wavelength) => (wavelength >= band.min && wavelength <= band.max ? spectralPowerDensity : emptyDensity);
}
