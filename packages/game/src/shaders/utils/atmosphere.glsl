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

#ifndef ATMOSPHERE_UNIFORMS
#define ATMOSPHERE_UNIFORMS

uniform float atmosphere_radius;

uniform float atmosphere_rayleighHeight; // height falloff of rayleigh scattering (in meters)
uniform vec3 atmosphere_rayleighCoeffs; // rayleigh scattering coefficients (1/m)

uniform float atmosphere_mieHeight; // height falloff of mie scattering (in meters)
uniform vec3 atmosphere_mieCoeffs; // mie scattering coefficients (1/m)
uniform vec3 atmosphere_mieAbsorptionCoeffs; // mie absorption coefficients (1/m)
uniform float atmosphere_mieAsymmetry; // mie scattering asymmetry (between -1 and 1)

uniform float atmosphere_ozoneHeight; // altitude of the ozone layer peak in meters above the surface
uniform vec3 atmosphere_ozoneCoeffs; // ozone absorption coefficients (1/m)
uniform float atmosphere_ozoneHalfWidth; // half-width of the triangular ozone profile in meters

uniform float atmosphere_sunIntensity; // controls atmosphere overall brightness

// The channels are the relative densities of Rayleigh, Mie and ozone respectively.
vec3 atmosphereDensityAtAltitude(float heightAboveSurface) {
    float rayleighDensity = exp(-heightAboveSurface / atmosphere_rayleighHeight);
    float mieDensity = exp(-heightAboveSurface / atmosphere_mieHeight);

    float ozoneDistance = abs(heightAboveSurface - atmosphere_ozoneHeight);
    float ozoneDensity = max(0.0, 1.0 - ozoneDistance / atmosphere_ozoneHalfWidth);

    return vec3(rayleighDensity, mieDensity, ozoneDensity);
}

vec3 atmosphereExtinctionFromDensity(vec3 density) {
    vec3 mieExtinctionCoeffs = atmosphere_mieCoeffs + atmosphere_mieAbsorptionCoeffs;
    return atmosphere_rayleighCoeffs * density.x
        + mieExtinctionCoeffs * density.y
        + atmosphere_ozoneCoeffs * density.z;
}

vec3 atmosphereTransmittanceFromIntegratedDensity(vec3 integratedDensity) {
    return exp(-atmosphereExtinctionFromDensity(integratedDensity));
}

#endif
