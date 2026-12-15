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
import { ok } from "@cosmos-journeyer/typescript";

import { makeSystemContentType } from "@/frontend/systemEntity/systemEntity";
import { TargetType } from "@/frontend/targeting/target";
import { createTargetContact, TargetAcquisition } from "@/frontend/targeting/targetContact";
import type { TargetContribution } from "@/frontend/targeting/targetContact";
import type { TargetCursorPresentationFactory } from "@/frontend/targeting/targetCursor";
import { createLandingPadTargetContribution } from "@/frontend/ui/targeting/landingPadTarget";

import type { GameModule } from "../gameModule";
import enUS from "./locales/en-US.json";
import frFR from "./locales/fr-FR.json";
import { Uplink } from "./uplink";
import type { UplinkModel } from "./uplinkModel";

const id = "uplink";

export const UplinkModule: GameModule = {
    id,
    setup: (api): void => {
        const { systemEntities, landingPad, rendering, targeting, i18n } = api;
        const t = i18n.registerLocales(id, { "en-US": enUS, "fr-FR": frFR });
        const type = makeSystemContentType<UplinkModel, Uplink>("uplink");

        systemEntities.registerSpatialGeometry(type, (entity) => entity.content);
        systemEntities.registerContentFactory(type, (model, { assets, scene }) =>
            ok(new Uplink(model.content, assets.materials.landingPad, scene)),
        );
        systemEntities.registerUpdate(type, (entity, { observerPosition, deltaSeconds }) => {
            entity.content.update(observerPosition, deltaSeconds);
        });

        landingPad.systemEntities.register(type, (entity) => entity.content.getLandingPadProvider());
        rendering.lighting.systemEntities.registerRegion(type, (entity) => entity.content);

        const uplinkCursorPresentation: TargetCursorPresentationFactory = (target) => ({
            displayName: target.properName ?? t("uplink"),
            typeName: t("uplink"),
            appearance: { shape: "rounded", minSize: 5, maxSize: 0 },
            getMinDistance: (candidate) => meters(candidate.getBoundingRadius() * 6),
        });

        targeting.systemEntities.register(type, (entity) => {
            const out: Array<TargetContribution> = [
                createTargetContact(
                    {
                        type: TargetType.CUSTOM,
                        properName: entity.model.name,
                        getTransform: () => entity.content.getTransform(),
                        getBoundingRadius: () => entity.content.getBoundingRadius(),
                        spectrum: entity.content.spectrum,
                    },
                    TargetAcquisition.KNOWN,
                    { createCursorPresentation: uplinkCursorPresentation },
                ),
            ];

            const landingPads = entity.content.getLandingPadProvider().getLandingPads();
            out.push(...landingPads.map((pad) => createLandingPadTargetContribution(pad)));

            return out;
        });
    },
};
