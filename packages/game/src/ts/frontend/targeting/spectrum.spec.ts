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

import { meters, watts } from "@cosmos-journeyer/physics";
import { describe, expect, it } from "vitest";

import { createFlatSpectrum, integrateSpectralPower, RadioBand, VisibleBand } from "./spectrum";

describe("spectrum integration", () => {
    it("integrates a flat spectrum to the power used to create it", () => {
        const power = watts(1234);
        const spectrum = createFlatSpectrum(power, RadioBand);

        expect(integrateSpectralPower(spectrum, RadioBand)).toBeCloseTo(power, 6);
    });

    it("only integrates the part of a spectrum inside the requested band", () => {
        const spectrum = createFlatSpectrum(watts(1), VisibleBand);
        const halfVisible = { min: meters(400e-9), max: meters(600e-9) };

        expect(integrateSpectralPower(spectrum, halfVisible)).toBeCloseTo(1 / 2, 6);
        expect(integrateSpectralPower(spectrum, { min: meters(1e-3), max: meters(1) })).toBe(0);
    });
});
