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

import { lightYears, lightYearsToMeters, meters } from "@cosmos-journeyer/physics";
import type { Meters } from "@cosmos-journeyer/physics";
import { assertUnreachable } from "@cosmos-journeyer/typescript";
import type { TFunction } from "i18next";

import { smoothstep } from "@/utils/math";

import { TargetType } from "../../targeting/target";
import type { Target } from "../../targeting/target";
import type { TargetCursorAppearance, TargetCursorPresentation } from "../../targeting/targetCursor";

/**
 * Returns the localized name shown for a core target.
 * @param target Target whose name is displayed.
 * @param t Translation function for object type labels.
 * @returns The proper name or localized target type name.
 */
export function getTargetDisplayName(target: Target, t: TFunction): string {
    return target.properName ?? getTargetTypeName(target, t);
}

/**
 * Returns the localized label for a core target's type.
 * @param target Target whose type is translated.
 * @param t Translation function for object type labels.
 * @returns Localized object type name.
 */
export function getTargetTypeName(target: Target, t: TFunction): string {
    switch (target.type) {
        case TargetType.STAR_SYSTEM:
            return t("objectTypes:starSystem");
        case TargetType.STAR:
            return t("objectTypes:star", { stellarType: target.stellarType });
        case TargetType.NEUTRON_STAR:
            return t("objectTypes:neutronStar");
        case TargetType.BLACK_HOLE:
            return t("objectTypes:blackHole");
        case TargetType.GAS_PLANET:
            return t("objectTypes:gasPlanet");
        case TargetType.TELLURIC_PLANET:
            return t("objectTypes:telluricPlanet");
        case TargetType.TELLURIC_SATELLITE:
            return t("objectTypes:telluricMoon");
        case TargetType.CUSTOM:
            return t("objectTypes:custom");
        case TargetType.ANOMALY:
            return t("objectTypes:anomaly");
        case TargetType.SPACESHIP:
            return t("objectTypes:spaceship");
        case TargetType.VEHICLE:
            return t("objectTypes:vehicle");
        default:
            return assertUnreachable(target);
    }
}

/**
 * Selects the cursor shape and size range used for a core target.
 * @param target Target whose cursor appearance is needed.
 * @returns Shape and size limits for the target cursor.
 */
export function getTargetCursorAppearance(target: Target): TargetCursorAppearance {
    switch (target.type) {
        case TargetType.ANOMALY:
            return {
                shape: "rounded",
                minSize: 5,
                maxSize: 0,
            };
        case TargetType.STAR_SYSTEM:
            return {
                shape: "rounded",
                minSize: 1.5,
                maxSize: 1.5,
            };
        case TargetType.SPACESHIP:
        case TargetType.VEHICLE:
            return {
                shape: "rotated",
                minSize: 1.5,
                maxSize: 1.5,
            };
        case TargetType.TELLURIC_SATELLITE:
            return {
                shape: "rounded",
                minSize: 5,
                maxSize: 0,
            };
        case TargetType.BLACK_HOLE:
        case TargetType.CUSTOM:
        case TargetType.GAS_PLANET:
        case TargetType.NEUTRON_STAR:
        case TargetType.STAR:
        case TargetType.TELLURIC_PLANET:
            return {
                shape: "rounded",
                minSize: 5,
                maxSize: 0,
            };
        default:
            return assertUnreachable(target);
    }
}

/**
 * Builds the default cursor presentation for a core target type.
 * @param target Target represented by the cursor.
 * @param t Translation function for object type labels.
 * @returns Display name, type label, appearance and proximity fade for the cursor.
 */
export function getDefaultTargetCursorPresentation(target: Target, t: TFunction): TargetCursorPresentation {
    return {
        displayName: getTargetDisplayName(target, t),
        typeName: getTargetTypeName(target, t),
        appearance: getTargetCursorAppearance(target),
        getMinDistance: getTargetMinDistance,
    };
}

/**
 * Computes presentation opacity from proximity and sensor detection.
 * @param target Target represented by the cursor.
 * @param distance Distance from the viewer to the target.
 * @param sensorRange Detection range, or `null` when no sensor fade applies.
 * @param proximityOpacity Cursor-supplied proximity fade in [0, 1].
 * @param isSelected Whether the target is currently selected.
 * @param hasKnownOverride Whether gameplay explicitly marks the target as known.
 * @returns Cursor opacity from zero (hidden) to one (fully visible).
 */
export function getTargetCursorOpacity(
    target: Target,
    distance: Meters,
    sensorRange: Meters | null,
    proximityOpacity: number,
    isSelected: boolean,
    hasKnownOverride: boolean,
): number {
    if (target.type === TargetType.STAR_SYSTEM && !isSelected) {
        return 0;
    }
    const localOpacity =
        target.type === TargetType.TELLURIC_SATELLITE && !isSelected && !hasKnownOverride
            ? 1 - smoothstep(target.orbitSemiMajorAxis * 6.4, target.orbitSemiMajorAxis * 8, distance)
            : 1;
    const detectionOpacity =
        sensorRange === null ? 1 : sensorRange > 0 ? 1 - smoothstep(sensorRange * 0.8, sensorRange, distance) : 0;
    return proximityOpacity * detectionOpacity * localOpacity;
}

/**
 * Fades core target cursors as the viewer approaches their physical bounds.
 * @param target Target represented by the cursor.
 * @returns Distance below which the cursor fades out, in meters.
 */
function getTargetMinDistance(target: Target): Meters {
    const radius = target.getBoundingRadius();
    switch (target.type) {
        case TargetType.CUSTOM:
            return meters(0);
        case TargetType.STAR_SYSTEM:
            return lightYearsToMeters(lightYears(2));
        case TargetType.SPACESHIP:
            return meters(radius * 15);
        case TargetType.VEHICLE:
        case TargetType.STAR:
        case TargetType.NEUTRON_STAR:
        case TargetType.BLACK_HOLE:
        case TargetType.GAS_PLANET:
        case TargetType.TELLURIC_PLANET:
        case TargetType.TELLURIC_SATELLITE:
        case TargetType.ANOMALY:
            return meters(radius * 10);
        default:
            return assertUnreachable(target);
    }
}
