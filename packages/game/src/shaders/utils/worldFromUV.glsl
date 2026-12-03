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

// Depth samples are reverse-Z NDC values. The cleared value of zero denotes the sky.
vec3 worldFromUV(vec2 uv, float depth, mat4 inverseProjectionView) {
    vec4 world = inverseProjectionView * vec4(uv * 2.0 - 1.0, depth, 1.0);
    return world.xyz / world.w;
}

vec3 viewRayFromUV(vec2 uv) {
    return normalize(worldFromUV(uv, 1.0, camera_inverseProjectionView) - camera_position);
}

// Use the largest finite f32 so the sky distance can also pass through WGSL.
const float NO_SCENE_HIT = 3.402823466e38;

float sceneDistanceFromDepth(vec2 uv, float depth) {
    if (depth == 0.0) {
        return NO_SCENE_HIT;
    }
    return distance(camera_position, worldFromUV(uv, depth, camera_inverseProjectionView));
}

bool hasSceneHit(float distance) {
    return distance < NO_SCENE_HIT;
}
