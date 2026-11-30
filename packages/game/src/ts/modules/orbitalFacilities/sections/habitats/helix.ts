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

import type { Meters, SquareMeters } from "@cosmos-journeyer/physics";

export type HelixHabitatModel = {
    type: "helixHabitat";
    radius: Meters;
    deltaRadius: Meters;
    helixCount: number;
    turnCount: number;
    /** Vertical rise over one complete turn. */
    pitch: Meters;
    sectionHeight: Meters;
    /** Number of mesh subdivisions per turn. */
    helixTessellation: number;
    attachmentTessellation: number;
    surface: {
        housing: SquareMeters;
        agriculture: SquareMeters;
    };
};
