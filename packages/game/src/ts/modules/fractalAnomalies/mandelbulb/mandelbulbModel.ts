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
import type { LinearSrgbColor, Meters } from "@cosmos-journeyer/physics";
import { getRngFromSeed, randRange } from "@cosmos-journeyer/random";

import { generateFractalAccentColor } from "../proceduralGeneration/fractalAccentColor";

export type MandelbulbContentModel = {
    type: "mandelbulb";
    radius: Meters;
    power: number;
    accentColor: LinearSrgbColor;
};

const ShapeStep = 300;

/**
 * @param seed Seed for reproducible procedural choices.
 * @returns The generated Mandelbulb content.
 */
export function generateMandelbulbModel(seed: number): MandelbulbContentModel {
    const rng = getRngFromSeed(seed);
    return {
        type: "mandelbulb",
        radius: meters(1_000e3),
        power: randRange(7, 10, rng, ShapeStep),
        accentColor: generateFractalAccentColor(rng),
    };
}
