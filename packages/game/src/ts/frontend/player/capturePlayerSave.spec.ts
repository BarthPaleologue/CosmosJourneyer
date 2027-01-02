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

import { describe, expect, it } from "vitest";

import type { RelativeCoordinates } from "@/backend/save/universeCoordinates";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { MissionService } from "@/frontend/missions/missionService";

import { capturePlayerSave } from "./capturePlayerSave";
import { Player } from "./player";

describe("capturePlayerSave", () => {
    it.each([null, "module-station"])(
        "snapshots the player and ship location before thumbnail creation (station: %s)",
        async (stationId) => {
            const { system } = getLoneStarSystem();
            const player = Player.Default(new UniverseBackend(new SystemEntityBackend()), new MissionService());
            const ship = player.serializedSpaceships[0];
            if (ship === undefined) {
                throw new Error("Default player has no spaceship");
            }

            const shipLocation: RelativeCoordinates = {
                type: "relative",
                universeObjectId: {
                    systemCoordinates: system.coordinates,
                    idInSystem: system.stellarObjects[0].id,
                },
                position: { x: 0, y: 0, z: 0 },
                rotation: { x: 0, y: 0, z: 0, w: 1 },
            };
            const thumbnail = Promise.withResolvers<string>();
            const savePromise = capturePlayerSave(
                player,
                ship.id,
                shipLocation,
                stationId,
                async () => thumbnail.promise,
            );

            shipLocation.position.x = 100;
            player.serializedSpaceships.length = 0;
            player.tutorials.flightCompleted = true;
            thumbnail.resolve("data:image/png;base64,dGh1bWJuYWls");

            const save = await savePromise;
            expect(save.playerLocation).toEqual({ type: "inSpaceship", shipId: ship.id });
            expect(save.shipLocations[ship.id]).toEqual(
                stationId === null
                    ? { ...shipLocation, position: { x: 0, y: 0, z: 0 } }
                    : {
                          type: "atStation",
                          universeObjectId: { systemCoordinates: system.coordinates, idInSystem: stationId },
                      },
            );
            expect(save.player.spaceShips).toEqual([ship]);
            expect(save.player.tutorials.flightCompleted).toBe(false);
            expect(save.thumbnail).toBe("data:image/png;base64,dGh1bWJuYWls");
        },
    );
});
