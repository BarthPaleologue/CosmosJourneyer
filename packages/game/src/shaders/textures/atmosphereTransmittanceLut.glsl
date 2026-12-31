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

precision highp float;

uniform float object_radius;
uniform vec2 atmosphere_transmittanceLutSize;

#include "../utils/atmosphereTransmittance.glsl";

#define TRANSMITTANCE_INTEGRATION_STEPS 128

void main() {
    vec2 coordinates = (gl_FragCoord.xy - 0.5) / (atmosphere_transmittanceLutSize - 1.0);

    float altitude;
    float zenithCosine;
    float distance;
    atmosphereTransmittanceRay(coordinates, object_radius, altitude, zenithCosine, distance);

    vec3 transmittance = atmosphereTransmittanceAlongRay(
        object_radius,
        altitude,
        zenithCosine,
        distance,
        TRANSMITTANCE_INTEGRATION_STEPS
    );

    gl_FragColor = vec4(transmittance, 1.0);
}
