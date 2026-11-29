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

import type { EngineBayModel } from "./engineBay";
import type { FusionSectionModel } from "./fusion";
import type { HabitatModel } from "./habitats";
import type { LandingBayModel } from "./landingBay";
import type { SolarSectionModel } from "./solar";
import type { UtilitySectionModel } from "./utility";

export type StationSectionModel =
    | EngineBayModel
    | UtilitySectionModel
    | SolarSectionModel
    | FusionSectionModel
    | HabitatModel
    | LandingBayModel;

export type ElevatorSectionModel =
    | UtilitySectionModel
    | SolarSectionModel
    | FusionSectionModel
    | HabitatModel
    | LandingBayModel;
