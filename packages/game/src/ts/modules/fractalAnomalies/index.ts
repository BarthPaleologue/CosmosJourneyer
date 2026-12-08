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

import { getRngFromSeed } from "@cosmos-journeyer/random";
import { ok } from "@cosmos-journeyer/typescript";
import { serializeStarSystemCoordinates } from "@cosmos-journeyer/universe-model";

import { makeSystemContentType } from "@/frontend/systemEntity/systemEntity";
import { TargetType } from "@/frontend/targeting/target";

import { hashString } from "@/utils/hash";

import type { GameModule } from "../gameModule";
import { generateFractalFlyByMissions } from "./fractalFlyByMissions";
import { JuliaSet } from "./juliaSet/juliaSet";
import type { JuliaSetContentModel } from "./juliaSet/juliaSetModel";
import { Mandelbox } from "./mandelbox/mandelbox";
import type { MandelboxContentModel } from "./mandelbox/mandelboxModel";
import { Mandelbulb } from "./mandelbulb/mandelbulb";
import type { MandelbulbContentModel } from "./mandelbulb/mandelbulbModel";
import { MengerSponge } from "./mengerSponge/mengerSponge";
import type { MengerSpongeContentModel } from "./mengerSponge/mengerSpongeModel";
import { generateFractalAnomalies } from "./proceduralGeneration/fractalEntityGenerator";
import { SierpinskiPyramid } from "./sierpinskiPyramid/sierpinskiPyramid";
import type { SierpinskiPyramidContentModel } from "./sierpinskiPyramid/sierpinskiPyramidModel";

const id = "fractal-anomalies";

export const FractalAnomalyModule: GameModule = {
    id,
    setup: ({ systemEntities, targeting, music, rendering, discovery, missions }) => {
        missions.registerProcedural(generateFractalFlyByMissions);
        systemEntities.registerProcedural(({ system, origin }) => {
            if (origin === "authored") {
                return [];
            }
            const rng = getRngFromSeed(hashString(`${id}/${serializeStarSystemCoordinates(system.coordinates)}`));
            return generateFractalAnomalies(system.name, system.stellarObjects, rng);
        });
        const mandelbulb = makeSystemContentType<MandelbulbContentModel, Mandelbulb>("mandelbulb");
        systemEntities.registerContentFactory(mandelbulb, (model, { scene, depthRendererManager }) =>
            ok(new Mandelbulb(model.content, scene, depthRendererManager)),
        );
        const mandelbox = makeSystemContentType<MandelboxContentModel, Mandelbox>("mandelbox");
        systemEntities.registerContentFactory(mandelbox, (model, { scene, depthRendererManager }) =>
            ok(new Mandelbox(model.content, scene, depthRendererManager)),
        );
        const juliaSet = makeSystemContentType<JuliaSetContentModel, JuliaSet>("juliaSet");
        systemEntities.registerContentFactory(juliaSet, (model, { scene, depthRendererManager }) =>
            ok(new JuliaSet(model.content, scene, depthRendererManager)),
        );
        const mengerSponge = makeSystemContentType<MengerSpongeContentModel, MengerSponge>("mengerSponge");
        systemEntities.registerContentFactory(mengerSponge, (model, { scene, depthRendererManager }) =>
            ok(new MengerSponge(model.content, scene, depthRendererManager)),
        );
        const sierpinskiPyramid = makeSystemContentType<SierpinskiPyramidContentModel, SierpinskiPyramid>(
            "sierpinskiPyramid",
        );
        systemEntities.registerContentFactory(sierpinskiPyramid, (model, { scene }) =>
            ok(new SierpinskiPyramid(model.content, scene)),
        );
        rendering.shadows.systemEntities.registerShadowCasters(sierpinskiPyramid, ({ content }) => [
            content.getTransform(),
        ]);
        for (const type of [mandelbulb, mandelbox, juliaSet, mengerSponge]) {
            systemEntities.registerUpdate(type, ({ content }, { deltaSeconds }) => {
                content.update(deltaSeconds);
            });
        }
        for (const type of [mandelbulb, mandelbox, juliaSet, mengerSponge, sierpinskiPyramid]) {
            systemEntities.registerSpatialGeometry(type, ({ content }) => content);
            systemEntities.registerGravitySource(type, ({ model, content }) => {
                if (model.placement.type !== "inOrbit") {
                    return null;
                }
                return {
                    mass: model.placement.mass,
                    position: content.getTransform().getAbsolutePosition(),
                    radius: content.getBoundingRadius(),
                };
            });
            discovery.systemEntities.register(type, {
                valueMultiplier: 2,
                getCategory: (t) => t("objectTypes:anomaly"),
                getScannableObject: (entity) => ({
                    id: entity.model.id,
                    name: entity.model.name,
                    getTransform: () => entity.content.getTransform(),
                    getBoundingRadius: () => entity.content.getBoundingRadius(),
                    scanRangeMultiplier: 1,
                }),
            });
            targeting.systemEntities.register(type, (entity) => [
                {
                    type: TargetType.ANOMALY,
                    properName: entity.model.name,
                    getTransform: () => entity.content.getTransform(),
                    getBoundingRadius: () => entity.content.getBoundingRadius(),
                },
            ]);
            music.systemEntities.register(type, ({ content }, { distance }) =>
                distance < content.getBoundingRadius() * 100 ? ["spacialWinds", "echoesOfTime"] : [],
            );
        }
    },
};
