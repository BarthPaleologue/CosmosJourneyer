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

import type { StarSystemModel } from "@cosmos-journeyer/universe-model";

import type { AssetsExtensionPoint } from "./assets";
import type { DiscoveryExtensionPoint } from "./discovery";
import type { I18nExtensionPoint } from "./i18n";
import type { LandingPadExtensionPoint } from "./landingPads";
import type { MissionsExtensionPoint } from "./missions";
import type { MusicExtensionPoint } from "./music";
import type { RenderingExtensionPoint } from "./rendering";
import type { StarMapSystemInfoExtensionPoint } from "./starMapSystemInfo";
import type { SystemEntitiesExtensionPoint } from "./systemEntities";
import type { TargetingExtensionPoint } from "./targeting";

export type GameModuleApi = Readonly<{
    i18n: I18nExtensionPoint;
    discovery: DiscoveryExtensionPoint;
    starSystems: {
        registerAuthored(model: StarSystemModel): void;
    };
    assets: AssetsExtensionPoint;
    systemEntities: SystemEntitiesExtensionPoint;
    targeting: TargetingExtensionPoint;
    music: MusicExtensionPoint;
    missions: MissionsExtensionPoint;
    rendering: RenderingExtensionPoint;
    landingPad: LandingPadExtensionPoint;
    starMapSystemInfo: StarMapSystemInfoExtensionPoint;
}>;
