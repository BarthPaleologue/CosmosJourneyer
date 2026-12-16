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

import { TargetType } from "@/frontend/targeting/target";
import type { Target } from "@/frontend/targeting/target";
import { createTargetContact, TargetAcquisition } from "@/frontend/targeting/targetContact";
import type { TargetContribution } from "@/frontend/targeting/targetContact";
import type { ILandingPad } from "@/frontend/universe/orbitalFacility/landingPadProvider";

/**
 * Creates the targeting contribution for a landing pad.
 * @param landingPad Landing pad to expose as a target.
 * @returns Sensor-acquired target with the shared landing-pad cursor presentation.
 */
export function createLandingPadTargetContribution(landingPad: ILandingPad): TargetContribution {
    const target: Target = {
        getTransform: () => landingPad.getTransform(),
        getBoundingRadius: () => landingPad.getBoundingRadius(),
        type: TargetType.CUSTOM,
    };

    return createTargetContact(target, TargetAcquisition.SENSOR, {
        createCursorPresentation: (_cursorTarget, t) => ({
            displayName: t("objectTypes:landingPadName", { padIdentifier: landingPad.getIdentifier() }),
            typeName: t("objectTypes:landingPad"),
            appearance: { shape: "rotated", minSize: 1.5, maxSize: 1.5 },
            getMinDistance: (candidate) => meters(candidate.getBoundingRadius() * 4),
        }),
    });
}
