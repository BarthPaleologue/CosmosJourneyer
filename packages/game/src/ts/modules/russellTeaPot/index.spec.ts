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

import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { createOrbitalObjectId } from "@cosmos-journeyer/universe-model";
import { describe, expect, it } from "vitest";

import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import type { SystemEntity } from "@/frontend/systemEntity/systemEntity";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";
import { TargetType } from "@/frontend/targeting/target";
import { TargetAcquisition } from "@/frontend/targeting/targetContact";

import { I18n } from "@/i18n";

import { RussellTeaPotModule } from ".";

describe("Russell teapot module", () => {
    it("requires sensors to detect the teapot", async () => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const processors = new SystemEntityProcessors();
        const transform = new TransformNode("russellTeaPot", scene);
        try {
            RussellTeaPotModule.setup(
                createGameModuleApi(
                    new UniverseBackend(new SystemEntityBackend()),
                    new SystemEntityLoader(),
                    processors,
                    new ModuleAssetRegistry(),
                    new StarMapSystemInfoRegistry(),
                    await I18n.New(),
                ),
            );
            const entity: SystemEntity = {
                model: {
                    id: "russellTeapot",
                    name: "Unassuming teapot",
                    content: { type: "russellTeaPot" },
                    placement: { type: "inFrame", parentId: createOrbitalObjectId([], "planet", 0) },
                },
                content: {
                    getTransform: () => transform,
                    dispose: () => {},
                },
                placement: { type: "inFrame", getTransform: () => transform },
            };

            const contributions = processors.targeting.dispatch(entity);
            expect(contributions).toHaveLength(1);
            expect(contributions[0]?.target.type).toBe(TargetType.CUSTOM);
            expect(contributions[0]?.acquisition).toBe(TargetAcquisition.SENSOR);
        } finally {
            processors.dispose();
            scene.dispose();
            engine.dispose();
        }
    });
});
