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

#define ATMOSPHERE_POINTS_FROM_CAMERA 12
#define ATMOSPHERE_OPTICAL_DEPTH_POINTS 12

#include "../utils/atmosphere.glsl";

vec3 celestialBodyUberShaderAtmosphereIntegrateDensity(vec3 rayOrigin, vec3 rayDir, float rayLength) {
    float stepSize = rayLength / (float(ATMOSPHERE_OPTICAL_DEPTH_POINTS) - 1.0);
    vec3 densitySamplePoint = rayOrigin;
    vec3 integratedDensity = vec3(0.0);

    for (int i = 0; i < ATMOSPHERE_OPTICAL_DEPTH_POINTS; i++) {
        float altitude = max(0.0, length(densitySamplePoint) - object_radius);
        integratedDensity += atmosphereDensityAtAltitude(altitude) * stepSize;
        densitySamplePoint += rayDir * stepSize;
    }

    return integratedDensity;
}

bool atmosphereStellarRayHitsGround(float radius, float radialProjection) {
    float horizonDistanceSquared = (radius - object_radius) * (radius + object_radius);
    return radialProjection < 0.0 && radialProjection * radialProjection >= horizonDistanceSquared;
}

vec3 celestialBodyUberShaderAtmosphereStellarTransmittance(vec3 samplePoint, float radius, vec3 starDir) {
    if (atmosphereStellarRayHitsGround(radius, dot(samplePoint, starDir))) {
        return vec3(0.0);
    }

    float entry, exit;
    if (!rayIntersectSphere(samplePoint, starDir, vec3(0.0), atmosphere_radius, entry, exit)) {
        return vec3(1.0);
    }
    return atmosphereTransmittanceFromIntegratedDensity(
        celestialBodyUberShaderAtmosphereIntegrateDensity(samplePoint, starDir, exit)
    );
}

bool celestialBodyUberShaderAtmosphereInterval(
    vec3 viewDir,
    float maximumDistance,
    out float atmosphereEnter,
    out float atmosphereExit
) {
    if (!rayIntersectSphere(camera_position, viewDir, object_position, atmosphere_radius, atmosphereEnter, atmosphereExit)) {
        return false;
    }

    atmosphereEnter = max(0.0, atmosphereEnter);
    atmosphereExit = min(maximumDistance, atmosphereExit);

    return atmosphereExit > atmosphereEnter;
}

vec3 celestialBodyUberShaderAtmosphereScatterSegment(
    vec3 originalColor,
    vec3 rayDir,
    float segmentStart,
    float segmentEnd
) {
    float distanceThroughAtmosphere = max(0.0, segmentEnd - segmentStart);
    if (distanceThroughAtmosphere <= 0.0) {
        return originalColor;
    }

    float stepLength = distanceThroughAtmosphere / float(ATMOSPHERE_POINTS_FROM_CAMERA);
    vec3 samplePoint = (camera_position - object_position) + rayDir * (segmentStart + 0.5 * stepLength);
    vec3 cameraTransmittance = vec3(1.0);

    vec3 rayleighSource[MAX_STARS];
    vec3 mieSource[MAX_STARS];
    vec3 scatteredLight[MAX_STARS];
    float g = atmosphere_mieAsymmetry;
    float gMagnitude = abs(g);
    float oneMinusMagnitude = 1.0 - gMagnitude;
    float gSquared = g * g;
    for (int star = 0; star < nbStars; star++) {
        float cosine = clamp(dot(rayDir, star_directions[star]), -1.0, 1.0);
        float angularFactor = 1.0 + cosine * cosine;

        float phaseRayleigh = 3.0 / (16.0 * PI) * angularFactor;
        // This form stays positive for grazing differences near the forward lobe.
        float mieDenominator = oneMinusMagnitude * oneMinusMagnitude
            + 2.0 * gMagnitude * (1.0 - sign(g) * cosine);
        float phaseMie = 3.0 * oneMinusMagnitude * (1.0 + gMagnitude) * angularFactor
            / (8.0 * PI * (2.0 + gSquared) * pow(mieDenominator, 1.5));
        rayleighSource[star] = phaseRayleigh * atmosphere_rayleighCoeffs;
        mieSource[star] = phaseMie * atmosphere_mieCoeffs;
        scatteredLight[star] = vec3(0.0);
    }

    for (int i = 0; i < ATMOSPHERE_POINTS_FROM_CAMERA; i++) {
        float radius = length(samplePoint);
        vec3 density = atmosphereDensityAtAltitude(max(0.0, radius - object_radius));
        vec3 opticalDepth = atmosphereExtinctionFromDensity(density) * stepLength;
        vec3 stepTransmittance = exp(-opticalDepth);
        // Integrate the constant source over the step, using the limit near zero extinction.
        vec3 stepIntegral = stepLength * mix(
            (1.0 - stepTransmittance) / max(opticalDepth, 1e-3),
            1.0 - 0.5 * opticalDepth,
            lessThan(opticalDepth, vec3(1e-3))
        );
        vec3 cameraWeight = cameraTransmittance * stepIntegral;

        for (int star = 0; star < nbStars; star++) {
            vec3 stellarTransmittance = celestialBodyUberShaderAtmosphereStellarTransmittance(samplePoint, radius, star_directions[star]);
            vec3 scattering = density.x * rayleighSource[star] + density.y * mieSource[star];
            scatteredLight[star] += scattering * stellarTransmittance * cameraWeight;
        }

        cameraTransmittance *= stepTransmittance;
        samplePoint += rayDir * stepLength;
    }

    vec3 attenuatedBackground = originalColor * cameraTransmittance;
    vec3 light = vec3(0.0);
    for (int star = 0; star < nbStars; star++) {
        light = max(light, attenuatedBackground + scatteredLight[star] * atmosphere_sunIntensity);
    }
    return light;
}
