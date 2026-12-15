import { getRngFromSeed } from "@cosmos-journeyer/random";
import type { StarSystemCoordinates, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import { beforeEach, describe, expect, it } from "vitest";

import { EncyclopaediaGalacticaLocal } from "@/backend/encyclopaedia/encyclopaediaGalacticaLocal";
import { MissionSerializedSchema, MissionType } from "@/backend/missions/missionSerialized";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import type { SystemContentModel } from "@/backend/systemEntity/systemEntityModel";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { getSolSystemModel } from "@/backend/universe/customSystems/sol/sol";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { Player } from "@/frontend/player/player";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import { makeSystemContentType } from "@/frontend/systemEntity/systemEntity";
import type { SystemContent } from "@/frontend/systemEntity/systemEntity";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";

import { I18n } from "@/i18n";
import { FractalAnomalyModule } from "@/modules/fractalAnomalies";
import { generateMandelbulbModel } from "@/modules/fractalAnomalies/mandelbulb/mandelbulbModel";
import { generateFractalPlacement } from "@/modules/fractalAnomalies/proceduralGeneration/fractalEntityGenerator";
import type { GameModuleApi } from "@/modules/gameModuleApi";
import type { EntityMissionGenerator } from "@/modules/missions";

import { generateSightseeingMissions } from "./generateSightSeeingMissions";
import { Mission } from "./mission";
import { MissionFlyByNode } from "./nodes/actions/sightseeing/missionFlyByNode";
import { MissionSequenceNode } from "./nodes/logic/missionSequenceNode";

describe("station mission generation by universe ID", () => {
    let backend: UniverseBackend;
    let player: Player;
    let stationId: UniverseObjectId;
    let neighborCoordinates: StarSystemCoordinates;
    let generators: Map<string, EntityMissionGenerator>;
    let api: GameModuleApi;
    let i18n: I18n;
    const timestamp = Date.UTC(2026, 10, 12, 12);
    beforeEach(async () => {
        backend = new UniverseBackend(new SystemEntityBackend());
        i18n = await I18n.New();
        generators = new Map();
        api = createGameModuleApi(
            { universe: backend, encyclopaedia: new EncyclopaediaGalacticaLocal(backend) },
            new SystemEntityLoader(),
            new SystemEntityProcessors(),
            new ModuleAssetRegistry(),
            new StarMapSystemInfoRegistry(),
            generators,
            i18n,
        );
        FractalAnomalyModule.setup(api);
        const system = getSolSystemModel();
        const neighbor = getLoneStarSystem().system;
        neighbor.coordinates = { ...system.coordinates, localX: 0.05 };
        neighborCoordinates = neighbor.coordinates;
        backend.registerAuthoredSystem(system);
        backend.registerAuthoredSystem(neighbor);
        backend.registerAuthoredEntities(
            neighbor.coordinates,
            Array.from({ length: 32 }, (_, index) => {
                return {
                    id: `anomaly-${index}`,
                    name: `Anomaly ${index}`,
                    content: generateMandelbulbModel(index),
                    placement: generateFractalPlacement(getRngFromSeed(index), [neighbor.stellarObjects[0].id]),
                };
            }),
        );
        player = Player.Default(backend);
        stationId = { systemCoordinates: system.coordinates, idInSystem: "module-station" };
    });

    /**
     * @param id Station offering the missions.
     * @param time Timestamp used to select the hourly mission set.
     * @returns Missions generated without requiring an orbital facility model.
     */
    function generate(id: UniverseObjectId, time: number) {
        const result = generateSightseeingMissions(id, backend, player, generators, time);
        if (!result.success) {
            throw result.error;
        }
        return result.value;
    }

    it("uses the supplied universe ID as the mission giver without a station model", () => {
        const missions = generate(stationId, timestamp);
        expect(missions.length).toBeGreaterThan(0);
        for (const mission of missions) {
            expect(mission.serialize().missionGiver).toEqual(stationId);
        }
    });

    it("describes fly-bys of fractal entities by name", () => {
        const flyBys = generate(stationId, timestamp).filter(
            (mission) => mission.missionType === MissionType.SIGHT_SEEING_FLY_BY,
        );
        expect(flyBys.length).toBeGreaterThan(0);
        expect(flyBys.some((mission) => /Anomaly \d+/.test(mission.describe(backend, i18n.getT())))).toBe(true);
    });

    it("offers and reloads a module's sequence of fly-bys, including a non-fractal entity", () => {
        api.systemEntities.registerAuthored(neighborCoordinates, [
            {
                id: "beacon",
                name: "Test beacon",
                content: { type: "test-beacon" },
                placement: { type: "inFrame", parentId: getLoneStarSystem().system.stellarObjects[0].id },
            },
        ]);
        const beacon = makeSystemContentType<SystemContentModel<"test-beacon">, SystemContent>("test-beacon");
        api.missions.systemEntities.register(beacon, ({ stationId: giver, targetId }) => {
            const sequence = new MissionSequenceNode([
                new MissionFlyByNode(targetId),
                new MissionFlyByNode({ systemCoordinates: targetId.systemCoordinates, idInSystem: "anomaly-0" }),
            ]);
            return [new Mission(sequence, 5_000, giver, MissionType.SIGHT_SEEING_FLY_BY)];
        });

        const sequences = generate(stationId, timestamp)
            .map((mission) => mission.serialize())
            .filter((mission) => mission.tree.type === "sequence");
        expect(sequences).toHaveLength(1);
        const [savedMission] = sequences;
        const loadedMission = Mission.Deserialize(MissionSerializedSchema.parse(savedMission), backend);
        const description = loadedMission?.describe(backend, i18n.getT());
        expect(description).toContain("Test beacon");
        expect(description).toContain("Anomaly 0");
    });

    it("keeps the same fly-by targets when a system lists its entities in reverse order", () => {
        const neighbor = backend.getSystemContentModelAt(neighborCoordinates);
        if (neighbor === null) {
            throw new Error("Missing neighboring system");
        }

        /**
         * @param universe The same neighborhood with a particular entity order.
         * @returns Sorted fixture IDs so the comparison ignores display order.
         */
        function offeredAnomalies(universe: UniverseBackend) {
            const result = generateSightseeingMissions(stationId, universe, player, generators, timestamp);
            if (!result.success) {
                throw result.error;
            }
            return result.value
                .flatMap((mission) => mission.getGuidanceTargetObjectIds())
                .map(({ idInSystem }) => idInSystem)
                .filter((id) => id.startsWith("anomaly-"))
                .sort();
        }

        const targets = offeredAnomalies(backend);
        expect(targets.length).toBeGreaterThan(0);
        expect(targets.length).toBeLessThan(neighbor.entities.length);

        const reordered = new UniverseBackend(new SystemEntityBackend());
        reordered.registerAuthoredSystem(getSolSystemModel());
        reordered.registerAuthoredSystem({ ...getLoneStarSystem().system, coordinates: neighborCoordinates });
        reordered.registerAuthoredEntities(neighborCoordinates, neighbor.entities.toReversed());
        expect(offeredAnomalies(reordered)).toEqual(targets);
    });

    it("keeps the same hourly set for equal IDs and samples new sets for another station or hour", () => {
        const first = generate(stationId, timestamp).map((mission) => mission.serialize().tree);
        expect(
            generate({ ...stationId, systemCoordinates: { ...stationId.systemCoordinates } }, timestamp + 59_999).map(
                (mission) => mission.serialize().tree,
            ),
        ).toEqual(first);
        expect(
            generate({ ...stationId, idInSystem: "other-station" }, timestamp).map(
                (mission) => mission.serialize().tree,
            ),
        ).not.toEqual(first);
        expect(generate(stationId, timestamp + 3_600_000).map((mission) => mission.serialize().tree)).not.toEqual(
            first,
        );
    });

    it("excludes already accepted and completed missions", () => {
        const [accepted, completed] = generate(stationId, timestamp);
        if (accepted === undefined || completed === undefined) {
            throw new Error("Expected two available missions");
        }
        player.currentMissions.push(accepted);
        player.completedMissions.push(completed);
        const remaining = generate(stationId, timestamp);
        expect(remaining.length).toBeGreaterThan(0);
        expect(remaining.some((mission) => mission.equals(accepted) || mission.equals(completed))).toBe(false);
    });

    it("returns an error when the station system cannot be resolved", () => {
        const unknownStation = {
            ...stationId,
            systemCoordinates: { ...stationId.systemCoordinates, starSectorX: 12345 },
        };
        expect(backend.getSystemContentModelAt(unknownStation.systemCoordinates)).toBeNull();
        const result = generateSightseeingMissions(unknownStation, backend, player, generators, timestamp);
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.error.message).toContain(stationId.idInSystem);
        }
    });
});
