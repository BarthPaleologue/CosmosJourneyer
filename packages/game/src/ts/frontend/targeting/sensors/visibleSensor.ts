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

import { meters, wattsPerSquareMeter } from "@cosmos-journeyer/physics";
import type { Meters, WattsPerSquareMeter } from "@cosmos-journeyer/physics";

import { integrateSpectralPower, VisibleBand } from "../spectrum";
import type { Target } from "../target";
import { getIsotropicDetectionRange } from "./sensor";
import type { Sensor } from "./sensor";

/** Detection distance per unit bounding radius for geometrically resolved objects. */
export const VisibleRangeFactor = 100;

/** Default minimum visible irradiance detectable by a ship sensor, in watts per square meter. */
export const DefaultVisibleSensitivity = wattsPerSquareMeter(1e-12);

export class VisibleSensor implements Sensor {
    private readonly sensitivity: WattsPerSquareMeter;

    constructor(sensitivity: WattsPerSquareMeter) {
        this.sensitivity = sensitivity;
    }

    getDetectionRange(target: Target): Meters {
        const geometricRange = meters(target.getBoundingRadius() * VisibleRangeFactor);
        if (target.spectrum === undefined) {
            return geometricRange;
        }

        const visiblePower = integrateSpectralPower(target.spectrum, VisibleBand);
        const emissionRange = getIsotropicDetectionRange(visiblePower, this.sensitivity);
        return meters(Math.max(geometricRange, emissionRange));
    }
}
