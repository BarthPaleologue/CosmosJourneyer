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
import type { Meters } from "@cosmos-journeyer/physics";

import type { SystemContentModel } from "@/backend/systemEntity/systemEntityModel";

export type PrimaryMirrorModel = {
    /** Aperture radius in meters, large enough to contain the first ring of segments. */
    apertureRadius: Meters;
    /** The conic must have finite normals across the mirror, including segment overhang. */
    shape: {
        focalLength: Meters;
        conicConstant: number;
    };
    segmentation: {
        tileRadius: Meters;
        gap: Meters;
    };
};

export type SpaceTelescopeModel = SystemContentModel<"spaceTelescope"> & {
    primaryMirror: PrimaryMirrorModel;
    insulationSheets: {
        size: Meters;
        count: number;
        spacing: Meters;
        distance: Meters;
    };
};

/** @returns Default telescope geometry. */
export function createSpaceTelescopeModel(): SpaceTelescopeModel {
    return {
        type: "spaceTelescope",
        primaryMirror: {
            apertureRadius: meters(20.25),
            shape: { focalLength: meters(15), conicConstant: -0.9967 },
            segmentation: { tileRadius: meters(0.75), gap: meters(0.07) },
        },
        insulationSheets: { size: meters(100), count: 7, spacing: meters(5), distance: meters(45) },
    };
}
