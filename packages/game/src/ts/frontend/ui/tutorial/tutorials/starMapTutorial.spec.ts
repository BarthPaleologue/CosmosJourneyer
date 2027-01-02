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

import { createInstance } from "i18next";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { MissionService } from "@/frontend/missions/missionService";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";

import { I18n } from "@/i18n";
import { OrbitalFacilitiesModule } from "@/modules/orbitalFacilities";

import { StarMapTutorial } from "./starMapTutorial";

const t = createInstance().getFixedT("en-US");

describe("StarMapTutorial", () => {
    let universeBackend: UniverseBackend;
    let processors: SystemEntityProcessors;
    let missions: MissionService;
    beforeEach(async () => {
        missions = new MissionService();
        processors = new SystemEntityProcessors();
        const i18n = await I18n.New();
        universeBackend = new UniverseBackend(new SystemEntityBackend());
        OrbitalFacilitiesModule.setup(
            createGameModuleApi(
                universeBackend,
                new SystemEntityLoader(),
                processors,
                new ModuleAssetRegistry(),
                new StarMapSystemInfoRegistry(),
                i18n,
                missions,
            ),
        );
    });
    afterEach(() => {
        processors.dispose();
    });
    it("spawns near a space station", () => {
        const tutorial = new StarMapTutorial(t);

        const saveDataResult = tutorial.getSaveData();
        expect(saveDataResult.success).toBe(true);
        if (!saveDataResult.success) {
            throw new Error("saveData is not successful");
        }

        const saveData = saveDataResult.value;

        expect(saveData.playerLocation.type).toBe("inSpaceship");
        if (saveData.playerLocation.type !== "inSpaceship") {
            throw new Error("saveData.playerLocation.type is not inSpaceship");
        }

        const shipId = saveData.playerLocation.shipId;

        const shipLocation = saveData.shipLocations[shipId];
        expect(shipLocation).not.toBe(undefined);
        if (shipLocation === undefined) {
            throw new Error("shipLocation is undefined");
        }

        expect(shipLocation.type).toBe("relative");
        if (shipLocation.type !== "relative") {
            throw new Error("shipLocation.location.type is not relative");
        }

        const targetModel = universeBackend.getObjectModel(shipLocation.universeObjectId);
        expect(targetModel?.type).toBe("systemEntity");
        const stationModel = targetModel?.type === "systemEntity" ? targetModel.object.content : null;

        expect(stationModel?.type).toBe("spaceStation");
    });

    it("has correct mission objectives", () => {
        const tutorial = new StarMapTutorial(t);

        const saveDataResult = tutorial.getSaveData();
        expect(saveDataResult.success).toBe(true);
        if (!saveDataResult.success) {
            throw new Error("saveData is not successful");
        }

        const saveData = saveDataResult.value;

        expect(saveData.player.currentMissions.length).toBeGreaterThan(0);

        for (const serializedMission of saveData.player.currentMissions) {
            const missionGiverId = serializedMission.missionGiver;
            const missionGiver = universeBackend.getObjectModel(missionGiverId);
            expect(missionGiver).not.toBe(null);

            const result = missions.deserializeMission(serializedMission, universeBackend);
            expect(result.type).toBe("available");
            if (result.type !== "available") {
                throw new Error(`Expected mission to restore: ${result.reason}`);
            }

            for (const targetSystem of result.mission.getTargetSystems()) {
                const systemModel = universeBackend.getSystemContentModelAt(targetSystem);
                expect(systemModel).not.toBe(null);
            }
        }
    });
});
