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

import type { Meters, Radians } from "@cosmos-journeyer/physics";

import type { OrbitalObjectId } from "./orbitalObjectId";

/**
 * Orientation of the orbital plane with respect to the reference plane.
 * @see https://en.wikipedia.org/wiki/Orbital_elements
 */
export type OrbitalPlane = {
    /**
     * Vertical tilt of the ellipse with respect to the reference plane, measured at the ascending node
     */
    inclination: Radians;

    /**
     * horizontally orients the ascending node of the ellipse (where the orbit passes from south to north through the reference plane)
     * with respect to the reference frame's vernal point.
     */
    longitudeOfAscendingNode: Radians;
};

/**
 * Represents an orbit in the p-norm space. (Euclidean space for p=2)
 * @see https://en.wikipedia.org/wiki/Orbital_elements
 */
export type Orbit = {
    /**
     * References to the parent bodies
     */
    parentIds: Array<OrbitalObjectId>;

    /**
     * Half the distance between the apoapsis and periapsis
     */
    semiMajorAxis: Meters;

    /**
     * Shape of the ellipse, describing how much it is elongated compared to a circle
     */
    eccentricity: number;

    /**
     * Orientation of the orbital plane with respect to the reference plane
     */
    plane: OrbitalPlane;

    /**
     * Defines the orientation of the ellipse in the orbital plane, as an angle measured from the ascending node to the periapsis
     */
    argumentOfPeriapsis: Radians;

    /**
     * The mean anomaly at t=0
     *
     * The mean anomaly M is a mathematically convenient fictitious "angle" which does not correspond to a real geometric angle,
     * but rather varies linearly with time, one whole orbital period being represented by an "angle" of 2π radians.
     * It can be converted into the true anomaly ν, which does represent the real geometric angle in the plane of the ellipse,
     * between periapsis (closest approach to the central body) and the position of the orbiting body at any given time
     */
    initialMeanAnomaly: Radians;

    /**
     * The norm to use for the orbit. 2 for Euclidean space, other numbers for funky shapes.
     * @see https://medium.com/@barth_29567/crazy-orbits-lets-make-squares-c91a427c6b26
     */
    p: number;
};
