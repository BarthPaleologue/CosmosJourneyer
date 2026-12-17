import { starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import { beforeEach, describe, expect, it } from "vitest";

import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { ModuleAssetRegistry } from "@/frontend/assets/moduleAssetRegistry";
import { createGameModuleApi } from "@/frontend/createGameModuleApi";
import { MissionService } from "@/frontend/missions/missionService";
import { MissionAndNode } from "@/frontend/missions/nodes/logic/missionAndNode";
import { MissionOrNode } from "@/frontend/missions/nodes/logic/missionOrNode";
import { MissionSequenceNode } from "@/frontend/missions/nodes/logic/missionSequenceNode";
import { MissionXorNode } from "@/frontend/missions/nodes/logic/missionXorNode";
import { Player } from "@/frontend/player/player";
import { StarMapSystemInfoRegistry } from "@/frontend/starmap/starMapSystemInfoRegistry";
import { SystemEntityLoader } from "@/frontend/systemEntity/systemEntityLoader";
import { SystemEntityProcessors } from "@/frontend/systemEntity/systemEntityProcessors";

import { I18n } from "@/i18n";
import { setupModules } from "@/modules/moduleLoader";

import {
    ArchitectureProofMissionType,
    ArchitectureProofModule,
    ArchitectureProofNode,
} from "./architectureProofModule";

describe("mission architecture proof module", () => {
    let backend: UniverseBackend;
    let missions: MissionService;
    let i18n: I18n;
    let processors: SystemEntityProcessors;
    const { system } = getLoneStarSystem();
    const stationId = { systemCoordinates: system.coordinates, idInSystem: "proof-station" };
    const timestamp = Date.UTC(2026, 10, 12, 12);

    beforeEach(async () => {
        backend = new UniverseBackend(new SystemEntityBackend());
        backend.registerAuthoredSystem(system);
        missions = new MissionService();
        processors = new SystemEntityProcessors();
        i18n = await I18n.New();
        const api = createGameModuleApi(
            backend,
            new SystemEntityLoader(),
            processors,
            new ModuleAssetRegistry(),
            new StarMapSystemInfoRegistry(),
            i18n,
            missions,
        );
        const result = setupModules([ArchitectureProofModule], api);
        if (!result.success) {
            throw result.error;
        }
    });

    it("contributes a customized mission category and provider through the module API", () => {
        const player = Player.Default(backend, missions);
        const result = missions.generateMissions(stationId, backend, player, timestamp);
        if (!result.success) {
            throw result.error;
        }

        const proofMission = result.value.find((mission) => mission.missionType === ArchitectureProofMissionType);
        expect(proofMission).toBeDefined();
        if (proofMission === undefined) {
            throw new Error("Expected architecture proof mission");
        }
        expect(proofMission.getTypeString(i18n.getT(), missions)).toBe("Architecture proof");
        expect(proofMission.getReward()).toBe(4321);
        expect(proofMission.serialize().tree.type).toBe("architecture_proof");
    });

    it("composes, serializes, restores, and executes its custom node through core logical operators", () => {
        const first = new ArchitectureProofNode(system.coordinates, "first", false);
        const second = new ArchitectureProofNode(system.coordinates, "second", false);
        const logicalTrees = [
            new MissionAndNode([first, second]),
            new MissionOrNode([first, second]),
            new MissionXorNode([first, second]),
            new MissionSequenceNode([first, second]),
        ];

        for (const tree of logicalTrees) {
            const serialized: Parameters<MissionService["deserializeNode"]>[0] = tree.serialize();
            const restored = missions.deserializeNode(serialized, backend);
            expect(restored.type).toBe("node");
            if (restored.type !== "node") {
                throw new Error("Expected restored logical tree");
            }
            expect(restored.node.serialize()).toEqual(serialized);
        }

        const node = new ArchitectureProofNode(system.coordinates, "execute", false);
        expect(node.isCompleted()).toBe(false);
        node.updateState({ currentSystem: { model: { coordinates: system.coordinates } } });
        expect(node.isCompleted()).toBe(true);
        expect(node.getTargetSystems().some((target) => starSystemCoordinatesEquals(target, system.coordinates))).toBe(
            true,
        );
    });

    it("round-trips the module's saved mission through player serialization", () => {
        const player = Player.Default(backend, missions);
        const result = missions.generateMissions(stationId, backend, player, timestamp);
        if (!result.success) {
            throw result.error;
        }
        const proofMission = result.value.find((mission) => mission.missionType === ArchitectureProofMissionType);
        if (proofMission === undefined) {
            throw new Error("Expected architecture proof mission");
        }
        player.currentMissions.push(proofMission);

        const serialized = Player.Serialize(player);
        const restored = Player.Deserialize(serialized, backend, missions);
        expect(restored.currentMissions).toHaveLength(1);
        expect(restored.currentMissions[0]?.serialize()).toEqual(proofMission.serialize());
    });
});
