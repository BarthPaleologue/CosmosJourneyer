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

import { expect, it } from "vitest";

import { createDefaultAtmosphereOptics } from "./atmosphereOptics";

it("preserves the default vertical optical depth when the atmosphere expands", () => {
    const reference = createDefaultAtmosphereOptics(100e3);
    const expanded = createDefaultAtmosphereOptics(250e3);

    for (const channel of ["r", "g", "b"] as const) {
        expect(expanded.rayleighScatteringCoefficients[channel] * expanded.rayleighScaleHeight).toBeCloseTo(
            reference.rayleighScatteringCoefficients[channel] * reference.rayleighScaleHeight,
            10,
        );
        expect(expanded.mieScatteringCoefficients[channel] * expanded.mieScaleHeight).toBeCloseTo(
            reference.mieScatteringCoefficients[channel] * reference.mieScaleHeight,
            10,
        );
        expect(expanded.mieAbsorptionCoefficients[channel] * expanded.mieScaleHeight).toBeCloseTo(
            reference.mieAbsorptionCoefficients[channel] * reference.mieScaleHeight,
            10,
        );
        expect(expanded.ozoneAbsorptionCoefficients[channel] * expanded.ozoneLayerHalfWidth).toBeCloseTo(
            reference.ozoneAbsorptionCoefficients[channel] * reference.ozoneLayerHalfWidth,
            10,
        );
    }
    expect(expanded.ozoneLayerAltitude / reference.ozoneLayerAltitude).toBeCloseTo(2.5);
});
