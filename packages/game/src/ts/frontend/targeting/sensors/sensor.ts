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

import { meters } from "@cosmos-journeyer/physics";
import type { Meters, Watts, WattsPerSquareMeter } from "@cosmos-journeyer/physics";

import type { Target } from "../target";

export interface Sensor {
    /**
     * Returns the farthest distance at which this sensor can detect a target.
     * @param target Target whose signature is evaluated.
     * @returns Detection range in meters, or zero when the target is undetectable by this sensor.
     */
    getDetectionRange(target: Target): Meters;
}

/**
 * Computes the detection range of an isotropic source from its emitted power and a receiver threshold.
 * @param power Total isotropic emitted power in watts.
 * @param sensitivity Minimum received irradiance in watts per square meter.
 * @returns Distance at which the received irradiance equals the sensitivity, in meters.
 */
export function getIsotropicDetectionRange(power: Watts, sensitivity: WattsPerSquareMeter): Meters {
    if (power <= 0) {
        return meters(0);
    }

    return meters(Math.sqrt(power / (4 * Math.PI * sensitivity)));
}
