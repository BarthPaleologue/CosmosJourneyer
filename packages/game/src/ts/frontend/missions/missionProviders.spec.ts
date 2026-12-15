import { generateMandelbulbModel } from "@cosmos-journeyer/universe-generation";
import { starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import type { StarSystemModel, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import { beforeEach, describe, expect, it } from "vitest";

import { SightSeeingMissionType } from "@/backend/missions/missionSerialized";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { getSolSystemModel } from "@/backend/universe/customSystems/sol/sol";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { Player } from "@/frontend/player/player";

import { Mission } from "./mission";
import type { MissionGenerationContext } from "./missionProvider";
import { MissionService } from "./missionService";
import { MissionFlyByNode } from "./nodes/actions/sightseeing/missionFlyByNode";

const ProviderMissionType = "providerTest";

describe("mission providers", () => {
    let backend: UniverseBackend;
    let system: StarSystemModel;
    let stationId: UniverseObjectId;
    let timestamp: number;

    beforeEach(() => {
        backend = new UniverseBackend(new SystemEntityBackend());
        system = getSolSystemModel();
        const neighbor = getLoneStarSystem().system;
        neighbor.coordinates = { ...system.coordinates, localX: 0.05 };
        neighbor.anomalies = Array.from({ length: 32 }, (_, index) =>
            generateMandelbulbModel(`anomaly-${index}`, index, `Anomaly ${index}`, neighbor.stellarObjects),
        );
        backend.registerAuthoredSystem(system);
        backend.registerAuthoredSystem(neighbor);
        stationId = { systemCoordinates: system.coordinates, idInSystem: "station" };
        timestamp = Date.UTC(2026, 10, 12, 12);
    });

    /**
     * @param missions Mission service generating offers.
     * @param player Player whose mission history filters offers.
     * @param time Timestamp selecting the hourly offer set.
     * @returns Generated offers, or throws the generation error.
     */
    function generate(missions: MissionService, player: Player, time: number) {
        const result = missions.generateMissions(stationId, backend, player, time);
        if (!result.success) {
            throw result.error;
        }
        return result.value;
    }

    /**
     * @param missions Mission service receiving the provider registration.
     * @param contexts Collection receiving each invocation context.
     */
    function registerTestProvider(missions: MissionService, contexts: Array<MissionGenerationContext>) {
        missions.registerType(ProviderMissionType, { translationKey: "missions:sightseeing:flyBy" });
        missions.registerProvider("testProvider", (context) => {
            contexts.push(context);
            if (
                !starSystemCoordinatesEquals(
                    context.targetSystem.system.coordinates,
                    context.missionGiver.systemCoordinates,
                )
            ) {
                return [];
            }

            const targetIdInSystem = context.targetSystem.system.planets[0]?.id ?? context.missionGiver.idInSystem;
            const objectId = {
                systemCoordinates: context.targetSystem.system.coordinates,
                idInSystem: targetIdInSystem,
            };
            return [new Mission(new MissionFlyByNode(objectId), 123, context.missionGiver, ProviderMissionType)];
        });
    }

    it("contributes offers when registered and removes them when omitted or unregistered", () => {
        const withoutProvider = new MissionService();
        const playerWithout = Player.Default(backend, withoutProvider);
        expect(
            generate(withoutProvider, playerWithout, timestamp).some(
                (mission) => mission.missionType === ProviderMissionType,
            ),
        ).toBe(false);

        const missions = new MissionService();
        registerTestProvider(missions, []);
        const player = Player.Default(backend, missions);
        const withProvider = generate(missions, player, timestamp);
        expect(withProvider.filter((mission) => mission.missionType === ProviderMissionType)).toHaveLength(1);

        missions.unregisterProvider("testProvider");
        expect(
            generate(missions, player, timestamp).some((mission) => mission.missionType === ProviderMissionType),
        ).toBe(false);
    });

    it("generates from universe models for unloaded systems", () => {
        const missions = new MissionService();
        const contexts: Array<MissionGenerationContext> = [];
        registerTestProvider(missions, contexts);
        const player = Player.Default(backend, missions);

        const offers = generate(missions, player, timestamp);
        expect(offers.length).toBeGreaterThan(0);
        expect(contexts.length).toBeGreaterThan(0);
        for (const context of contexts) {
            expect(context.targetSystem.system.name).toBeTruthy();
            expect(Array.isArray(context.targetSystem.entities)).toBe(true);
        }
        expect(contexts.some((context) => context.targetSystem.system.name === system.name)).toBe(true);
    });

    it("produces deterministic offers for identical inputs", () => {
        const firstService = new MissionService();
        const secondService = new MissionService();
        registerTestProvider(firstService, []);
        registerTestProvider(secondService, []);
        const firstPlayer = Player.Default(backend, firstService);
        const secondPlayer = Player.Default(backend, secondService);

        const serializeTrees = (service: MissionService, player: Player, time: number) =>
            generate(service, player, time).map((mission) => mission.serialize());

        expect(serializeTrees(firstService, firstPlayer, timestamp)).toEqual(
            serializeTrees(secondService, secondPlayer, timestamp),
        );
        expect(serializeTrees(firstService, firstPlayer, timestamp + 59_999)).toEqual(
            serializeTrees(firstService, firstPlayer, timestamp),
        );
        expect(serializeTrees(firstService, firstPlayer, timestamp + 3_600_000)).not.toEqual(
            serializeTrees(firstService, firstPlayer, timestamp),
        );
    });

    it("isolates each provider's deterministic stream from other providers", () => {
        const registerSampleProvider = (missions: MissionService, providerId: string, missionType: string): void => {
            missions.registerProvider(providerId, (context) => {
                if (
                    !starSystemCoordinatesEquals(
                        context.targetSystem.system.coordinates,
                        context.missionGiver.systemCoordinates,
                    )
                ) {
                    return [];
                }
                const objectId = {
                    systemCoordinates: context.targetSystem.system.coordinates,
                    idInSystem: `sample:${context.rng(0)}:${context.rng(1)}`,
                };
                return [new Mission(new MissionFlyByNode(objectId), 1, context.missionGiver, missionType)];
            });
        };
        const sampleTree = (missions: MissionService, player: Player, missionType: string) => {
            const offer = generate(missions, player, timestamp).find((mission) => mission.missionType === missionType);
            return offer?.serialize().tree;
        };

        const singleProvider = new MissionService();
        registerSampleProvider(singleProvider, "sampleProviderA", "sampleA");
        const singlePlayer = Player.Default(backend, singleProvider);
        const baselineTree = sampleTree(singleProvider, singlePlayer, "sampleA");

        const multipleProviders = new MissionService();
        registerSampleProvider(multipleProviders, "sampleProviderA", "sampleA");
        registerSampleProvider(multipleProviders, "sampleProviderB", "sampleB");
        const multiplePlayer = Player.Default(backend, multipleProviders);

        const sampleATree = sampleTree(multipleProviders, multiplePlayer, "sampleA");
        const sampleBTree = sampleTree(multipleProviders, multiplePlayer, "sampleB");
        expect(sampleATree).toBeDefined();
        expect(sampleATree).toEqual(baselineTree);
        expect(sampleBTree).toBeDefined();
        expect(sampleBTree).not.toEqual(sampleATree);
    });

    it("keeps local and neighboring-system eligibility unchanged", () => {
        const missions = new MissionService();
        const player = Player.Default(backend, missions);
        const offers = generate(missions, player, timestamp);

        const terminator = offers.filter(
            (mission) => mission.missionType === SightSeeingMissionType.TERMINATOR_LANDING,
        );
        expect(terminator.length).toBeGreaterThan(0);
        for (const mission of terminator) {
            for (const target of mission.getTargetSystems()) {
                expect(starSystemCoordinatesEquals(target, system.coordinates)).toBe(true);
            }
        }

        const flyBy = offers.filter((mission) => mission.missionType === SightSeeingMissionType.FLY_BY);
        expect(flyBy.length).toBeGreaterThan(0);
        for (const mission of flyBy) {
            for (const target of mission.getTargetSystems()) {
                expect(starSystemCoordinatesEquals(target, system.coordinates)).toBe(false);
            }
        }
    });

    it("filters duplicates against accepted and completed missions", () => {
        const missions = new MissionService();
        registerTestProvider(missions, []);
        const player = Player.Default(backend, missions);
        const offers = generate(missions, player, timestamp);
        const accepted = offers.find((mission) => mission.missionType === ProviderMissionType);
        if (accepted === undefined) {
            throw new Error("Expected provider mission");
        }
        player.currentMissions.push(accepted);

        expect(generate(missions, player, timestamp).some((mission) => mission.equals(accepted))).toBe(false);

        player.currentMissions = [];
        player.completedMissions.push(accepted);
        expect(generate(missions, player, timestamp).some((mission) => mission.equals(accepted))).toBe(false);
    });

    it("isolates provider failures so other providers still contribute", () => {
        const missions = new MissionService();
        missions.registerProvider("failing", () => {
            throw new Error("provider failed");
        });
        const player = Player.Default(backend, missions);
        const offers = generate(missions, player, timestamp);
        expect(offers.some((mission) => mission.missionType === SightSeeingMissionType.TERMINATOR_LANDING)).toBe(true);
    });
});
