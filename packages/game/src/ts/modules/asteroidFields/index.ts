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

import type { GameModule } from "../gameModule";
import enUS from "./locales/en-US.json";
import frFR from "./locales/fr-FR.json";
import { generateAsteroidFieldMissions, AsteroidFieldMissionType } from "./missions/generateAsteroidFieldMissions";
import { MissionAsteroidFieldNode } from "./missions/missionAsteroidFieldNode";
import { MissionAsteroidFieldNodeSerializedSchema } from "./missions/missionAsteroidFieldNodeSerialized";
import { asteroidFieldsI18nNamespace, asteroidFieldsModuleId } from "./moduleId";

export { asteroidFieldsModuleId } from "./moduleId";

export const AsteroidFieldsModule: GameModule = {
    id: asteroidFieldsModuleId,
    setup: (api) => {
        api.i18n.registerLocales(asteroidFieldsModuleId, { "en-US": enUS, "fr-FR": frFR });

        api.missions.registerNodeType("asteroid_field", {
            schema: MissionAsteroidFieldNodeSerializedSchema,
            deserialize: (data, context) => {
                const node = MissionAsteroidFieldNode.New(data.objectId, context.universeBackend);
                node?.setState(data.state);
                return node;
            },
        });
        api.missions.registerType(AsteroidFieldMissionType, {
            translationKey: `${asteroidFieldsI18nNamespace}:missionType`,
        });
        api.missions.registerProvider("asteroidFields", generateAsteroidFieldMissions);
    },
};
