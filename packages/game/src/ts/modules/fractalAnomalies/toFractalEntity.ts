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

import { radians } from "@cosmos-journeyer/physics";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import type { AnomalyModel } from "@cosmos-journeyer/universe-model";

import type { InOrbitPlacementModel, SystemEntityModel } from "@/backend/systemEntity/systemEntityModel";

import type { JuliaSetContentModel } from "./juliaSet/juliaSetModel";
import type { MandelboxContentModel } from "./mandelbox/mandelboxModel";
import type { MandelbulbContentModel } from "./mandelbulb/mandelbulbModel";
import type { MengerSpongeContentModel } from "./mengerSponge/mengerSpongeModel";
import type { SierpinskiPyramidContentModel } from "./sierpinskiPyramid/sierpinskiPyramidModel";

export type FractalModel =
    | MandelbulbContentModel
    | MandelboxContentModel
    | JuliaSetContentModel
    | MengerSpongeContentModel
    | SierpinskiPyramidContentModel;

/**
 * @param model Fractal with its orbital placement.
 * @returns Entity whose placement is simulated by the core.
 */
export function toFractalEntity(
    model: DeepReadonly<AnomalyModel>,
): SystemEntityModel<FractalModel, InOrbitPlacementModel> {
    const { id, name, orbit, mass, spin, ...content } = model;
    return {
        id,
        name,
        content,
        placement: {
            type: "inOrbit",
            orbit: { ...orbit, parentIds: [...orbit.parentIds] },
            mass,
            attitude: {
                spin: { ...spin },
                localFrameOrientation: { yaw: radians(0), pitch: radians(0), roll: radians(0) },
            },
        },
    };
}
