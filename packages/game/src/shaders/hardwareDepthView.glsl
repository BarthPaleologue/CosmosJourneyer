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

varying vec2 vUV;
uniform highp sampler2D depthSampler;
uniform mat4 inverseProjection;
uniform float nearPlane;

void main() {
    float depth = texture2D(depthSampler, vUV).r;
    if (depth == 0.0) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
    }

    vec4 view = inverseProjection * vec4(vUV * 2.0 - 1.0, depth, 1.0);
    float distanceInNearPlanes = abs(view.z / view.w) / nearPlane;
    // Keep contrast over astronomical distances with a fixed range of 32 doublings from the near plane.
    float brightness = mix(1.0, 0.1, clamp(log2(distanceInNearPlanes) / 32.0, 0.0, 1.0));
    gl_FragColor = vec4(vec3(brightness), 1.0);
}
