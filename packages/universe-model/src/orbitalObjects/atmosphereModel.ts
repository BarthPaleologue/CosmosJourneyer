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

import type { AerosolModel, GasMix, Pascals } from "@cosmos-journeyer/physics";

export type AtmosphereModel = {
    /**
     * The pressure of the atmosphere in Pa at sea level.
     * For gas giants, this is 100000 Pa by definition.
     */
    seaLevelPressure: Pascals;

    /**
     * The amount of greenhouse gases in the atmosphere (between 0 and 1)
     */
    greenHouseEffectFactor: number;

    /** The gases and their mole/volume fractions. Fractions are normalized when used. */
    gasMix: GasMix;

    /** Aerosols responsible for wavelength-dependent Mie scattering. */
    aerosols: AerosolModel;
};
