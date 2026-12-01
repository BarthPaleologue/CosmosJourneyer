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

import { meters } from "@cosmos-journeyer/physics";
import { getRngFromSeed, randRangeInt } from "@cosmos-journeyer/random";

import type { HelixHabitatModel } from "@/modules/orbitalFacilities/sections/habitats/helix";

const preferredMaximumPathLength = meters(150_000);

/**
 * @param seed Seed for reproducible procedural choices.
 * @param surface Required housing and agriculture areas.
 * @returns A helical habitat section fitted to the surface.
 */
export function generateHelixHabitatModel(
    seed: number,
    surface: Readonly<HelixHabitatModel["surface"]>,
): HelixHabitatModel {
    const rng = getRngFromSeed(seed);
    const nominalRadius = meters(10e3 + rng(0) * 10e3);
    const deltaRadius = meters(700 + rng(1) * 200);
    const helixCount = randRangeInt(2, 4, rng, 654);
    const seededThicknessFactor = randRangeInt(1, 5 - helixCount, rng, 150);
    const helixPitchMultiplier = 1 + 0.3 * (rng(2) * 2 - 1);
    const attachmentTessellation = 6 + 2 * Math.floor(rng(4) * 2);
    const nominalTurnPerimeter = 2 * Math.PI * nominalRadius;
    const areaPerHelix = (surface.housing + surface.agriculture) / helixCount;

    const fitHelix = (sectionThicknessFactor: number) => {
        const sectionHeight = meters(deltaRadius * sectionThicknessFactor);
        const turnCount = Math.ceil(areaPerHelix / (nominalTurnPerimeter * sectionHeight));
        const radius = meters(areaPerHelix / (2 * Math.PI * turnCount * sectionHeight));
        const pitch = meters(2 * radius * helixPitchMultiplier);
        const pathLength = meters(turnCount * Math.hypot(2 * Math.PI * radius, pitch));
        return { radius, sectionHeight, turnCount, pitch, pathLength };
    };

    let geometry = fitHelix(seededThicknessFactor);
    for (let factor = seededThicknessFactor + 1; geometry.pathLength > preferredMaximumPathLength; factor++) {
        const next = fitHelix(factor);
        // Evenly rotated strands are offset by a fraction of one turn along the axis.
        if (next.sectionHeight >= next.pitch / helixCount) {
            break;
        }
        geometry = next;
    }

    const { radius, sectionHeight, turnCount, pitch } = geometry;
    return {
        type: "helixHabitat",
        surface,
        radius,
        deltaRadius,
        helixCount,
        sectionHeight,
        turnCount,
        pitch,
        helixTessellation: Math.floor((turnCount * nominalTurnPerimeter) / deltaRadius),
        attachmentTessellation,
    };
}
