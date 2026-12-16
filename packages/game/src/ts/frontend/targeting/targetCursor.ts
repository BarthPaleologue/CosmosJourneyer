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

import type { Meters } from "@cosmos-journeyer/physics";
import type { TFunction } from "i18next";

import type { Target } from "./target";

export type TargetCursorAppearance = {
    readonly shape: "rotated" | "rounded";
    readonly minSize: number;
    readonly maxSize: number;
};

export type TargetCursorPresentation = {
    readonly displayName: string;
    readonly typeName: string;
    readonly appearance: TargetCursorAppearance;
    /** Minimum distance below which the cursor fades out, in meters. */
    readonly getMinDistance: (target: Target) => Meters;
};

/**
 * Creates the presentation for a target cursor.
 * @param target Target represented by the cursor.
 * @param t Core translator used for shared distance and duration formatting.
 * @returns Presentation data consumed by the cursor layer.
 */
export type TargetCursorPresentationFactory = (target: Target, t: TFunction) => TargetCursorPresentation;
