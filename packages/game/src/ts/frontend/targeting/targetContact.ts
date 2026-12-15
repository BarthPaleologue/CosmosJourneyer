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

import { TargetType } from "./target";
import type { Target } from "./target";
import type { TargetCursorPresentationFactory } from "./targetCursor";

export const TargetAcquisition = {
    KNOWN: "known",
    SENSOR: "sensor",
} as const;

export type TargetAcquisition = (typeof TargetAcquisition)[keyof typeof TargetAcquisition];

export type TargetContribution = {
    readonly target: Target;
    readonly acquisition: TargetAcquisition;
    /** Optional module-provided cursor presentation for targets outside the core target families. */
    readonly createCursorPresentation?: TargetCursorPresentationFactory;
};

export type TargetContact = TargetContribution;

/**
 * Associates a target with how it became available to the player.
 * @param target Target represented by the contact.
 * @param acquisition Whether it is known directly or detected by sensors.
 * @param options Optional presentation settings, such as a module-provided cursor factory.
 * @returns Contact data used by the targeting system.
 */
export function createTargetContact(
    target: Target,
    acquisition: TargetAcquisition,
    options?: Partial<{ createCursorPresentation: TargetCursorPresentationFactory }>,
): TargetContact {
    if (options?.createCursorPresentation === undefined) {
        return { target, acquisition };
    }
    return { target, acquisition, createCursorPresentation: options.createCursorPresentation };
}

/**
 * Creates a contact using the default acquisition policy for its target type.
 * @param target Target whose type determines its default acquisition state.
 * @returns Contact initialized as known or sensor-detected.
 */
export function createDefaultTargetContact(target: Target): TargetContact {
    const acquisition = defaultAcquisition[target.type];
    return { target, acquisition };
}

const defaultAcquisition = {
    [TargetType.STAR_SYSTEM]: TargetAcquisition.KNOWN,
    [TargetType.STAR]: TargetAcquisition.KNOWN,
    [TargetType.NEUTRON_STAR]: TargetAcquisition.KNOWN,
    [TargetType.BLACK_HOLE]: TargetAcquisition.KNOWN,
    [TargetType.GAS_PLANET]: TargetAcquisition.KNOWN,
    [TargetType.TELLURIC_PLANET]: TargetAcquisition.KNOWN,
    [TargetType.TELLURIC_SATELLITE]: TargetAcquisition.KNOWN,
    [TargetType.CUSTOM]: TargetAcquisition.KNOWN,
    [TargetType.ANOMALY]: TargetAcquisition.SENSOR,
    [TargetType.SPACESHIP]: TargetAcquisition.SENSOR,
    [TargetType.VEHICLE]: TargetAcquisition.SENSOR,
} satisfies Record<TargetType, TargetAcquisition>;
