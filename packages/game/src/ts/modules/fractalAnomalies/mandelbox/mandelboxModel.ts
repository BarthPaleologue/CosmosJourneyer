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

export type MandelboxContentModel = {
    type: "mandelbox";
    radius: Meters;
    mr2: number;
    spread: number;
    color: LinearSrgbColor;
};

const ShapeStep = 300;

/**
 * @param seed Seed for reproducible procedural choices.
 * @returns The generated Mandelbox content.
 */
export function generateMandelboxModel(seed: number): MandelboxContentModel {
    const rng = getRngFromSeed(seed);
    return {
        type: "mandelbox",
        radius: meters(200e3),
        mr2: randRange(0, 1, rng, ShapeStep),
        spread: randRange(1, 1.5, rng, ShapeStep + 1),
        color: generateFractalAccentColor(rng),
    };
}
