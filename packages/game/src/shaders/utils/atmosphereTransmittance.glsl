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

#ifndef ATMOSPHERE_TRANSMITTANCE
#define ATMOSPHERE_TRANSMITTANCE

#include "./atmosphere.glsl";

float atmosphereDistanceToTop(float radius, float zenithCosine) {
    float projection = radius * zenithCosine;
    float radialGap = max(0.0, (atmosphere_radius - radius) * (atmosphere_radius + radius));
    float root = sqrt(projection * projection + radialGap);
    // Rationalize the outward case to preserve short distances at the top.
    return projection > 0.0 ? radialGap / (root + projection) : root - projection;
}

vec3 atmosphereTransmittanceAlongRay(
    float groundRadius,
    float altitude,
    float zenithCosine,
    float distance,
    int sampleCount
) {
    float radius = groundRadius + altitude;
    float stepLength = distance / float(sampleCount);
    vec3 integratedDensity = vec3(0.0);
    for (int i = 0; i < sampleCount; i++) {
        float travel = (float(i) + 0.5) * stepLength;
        float radiusSquaredChange = travel * (2.0 * radius * zenithCosine + travel);
        float sampleRadius = sqrt(radius * radius + radiusSquaredChange);
        // Compute the change in altitude without subtracting two planetary radii.
        float sampleAltitude = altitude + radiusSquaredChange / (sampleRadius + radius);
        integratedDensity += atmosphereDensityAtAltitude(max(0.0, sampleAltitude));
    }
    return atmosphereTransmittanceFromIntegratedDensity(integratedDensity * stepLength);
}

float atmosphereHorizonDistance(float groundRadius, float radius) {
    return sqrt(max(0.0, (radius - groundRadius) * (radius + groundRadius)));
}

// Bruneton's parameterization as used by Hillaire (section 5.2).
vec2 atmosphereTransmittanceCoordinates(float groundRadius, float radius, float zenithCosine) {
    float horizonAtTop = atmosphereHorizonDistance(groundRadius, atmosphere_radius);
    float horizonAtSample = atmosphereHorizonDistance(groundRadius, radius);
    float shortestDistance = max(0.0, atmosphere_radius - radius);
    float longestDistance = horizonAtSample + horizonAtTop;
    float distance = atmosphereDistanceToTop(radius, zenithCosine);
    return clamp(vec2(
        (distance - shortestDistance) / (longestDistance - shortestDistance),
        horizonAtSample / horizonAtTop
    ), 0.0, 1.0);
}

void atmosphereTransmittanceRay(vec2 coordinates, float groundRadius, out float altitude, out float zenithCosine, out float distance) {
    float horizonAtTop = atmosphereHorizonDistance(groundRadius, atmosphere_radius);
    float horizonAtSample = coordinates.y * horizonAtTop;
    float radius = sqrt(groundRadius * groundRadius + horizonAtSample * horizonAtSample);
    altitude = horizonAtSample * horizonAtSample / (radius + groundRadius);
    float shortestDistance = (atmosphere_radius - groundRadius) * (1.0 - coordinates.y * coordinates.y)
        * ((atmosphere_radius + groundRadius) / (atmosphere_radius + radius));
    distance = mix(shortestDistance, horizonAtSample + horizonAtTop, coordinates.x);
    // Every outward direction at this corner has zero distance to the top.
    zenithCosine = distance == 0.0 ? 1.0 : clamp(
        (shortestDistance * (atmosphere_radius + radius) - distance * distance) / (2.0 * radius * distance),
        -1.0,
        1.0
    );
}

#endif
