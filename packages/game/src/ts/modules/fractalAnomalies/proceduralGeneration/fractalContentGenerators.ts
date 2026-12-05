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

import type { JuliaSetContentModel } from "../juliaSet/juliaSetModel";
import { generateJuliaSetModel } from "../juliaSet/juliaSetModel";
import type { MandelboxContentModel } from "../mandelbox/mandelboxModel";
import { generateMandelboxModel } from "../mandelbox/mandelboxModel";
import type { MandelbulbContentModel } from "../mandelbulb/mandelbulbModel";
import { generateMandelbulbModel } from "../mandelbulb/mandelbulbModel";
import type { MengerSpongeContentModel } from "../mengerSponge/mengerSpongeModel";
import { generateMengerSpongeModel } from "../mengerSponge/mengerSpongeModel";
import type { SierpinskiPyramidContentModel } from "../sierpinskiPyramid/sierpinskiPyramidModel";
import { generateSierpinskiPyramidModel } from "../sierpinskiPyramid/sierpinskiPyramidModel";

export type FractalContentModel =
    | MandelbulbContentModel
    | MandelboxContentModel
    | JuliaSetContentModel
    | SierpinskiPyramidContentModel
    | MengerSpongeContentModel;

type FractalContentGenerator = (seed: number) => FractalContentModel;

// Insertion order determines the type selected for a given random draw.
export const fractalContentGenerators: ReadonlyMap<string, FractalContentGenerator> = new Map<
    string,
    FractalContentGenerator
>([
    ["mandelbulb", generateMandelbulbModel],
    ["mandelbox", generateMandelboxModel],
    ["juliaSet", generateJuliaSetModel],
    ["sierpinskiPyramid", generateSierpinskiPyramidModel],
    ["mengerSponge", generateMengerSpongeModel],
]);
