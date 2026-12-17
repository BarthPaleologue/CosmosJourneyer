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

import { ok } from "@cosmos-journeyer/typescript";

import { makeSystemContentType } from "@/frontend/systemEntity/systemEntity";

import type { GameModule } from "../gameModule";
import { AsteroidField } from "./asteroidField";
import { generateAsteroidFieldModels } from "./asteroidFieldModel";
import type { AsteroidFieldModel } from "./asteroidFieldModel";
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

        const type = makeSystemContentType<AsteroidFieldModel, AsteroidField>("asteroidField");
        api.systemEntities.registerProcedural(({ system }) => generateAsteroidFieldModels(system));
        api.systemEntities.registerContentFactory(type, (model, { scene, assets }) => {
            const content = model.content;
            return ok(
                new AsteroidField(
                    content.seed,
                    content.innerRadius,
                    content.outerRadius,
                    scene,
                    assets.objects.asteroids,
                    model.id,
                ),
            );
        });
        api.systemEntities.registerUpdate(type, (entity, { observerPosition, deltaSeconds }) => {
            entity.content.update(observerPosition, deltaSeconds);
        });
        api.systemEntities.registerRingVolume(type, (entity) => [entity.content.getRingVolume()]);
        api.systemEntities.registerWarpInfluence(type, (entity) => [
            {
                type: "ring",
                volume: entity.content.getRingVolume(),
            },
        ]);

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
