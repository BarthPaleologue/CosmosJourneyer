import { StarSystemCoordinatesSchema, starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import type { StarSystemCoordinates, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { MissionSerializedSchema } from "@/backend/missions/missionSerialized";
import type { MissionSerialized } from "@/backend/missions/missionSerialized";
import { SerializedPlayerSchema } from "@/backend/player/serializedPlayer";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { getLoneStarSystem } from "@/backend/universe/customSystems/loneStar";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { Player } from "@/frontend/player/player";

import { Mission } from "./mission";
import { MissionService } from "./missionService";
import type { MissionNode } from "./nodes/missionNode";
import type { MissionNodeBase } from "./nodes/missionNodeBase";

const FutureNodeSchema = z.object({
    type: z.literal("future_module_node"),
    system: StarSystemCoordinatesSchema,
    payload: z.object({
        progress: z.number(),
    }),
    state: z.enum(["idle", "done"]).default("idle"),
});

type FutureNodeSerialized = z.infer<typeof FutureNodeSchema>;

class FutureNode implements MissionNodeBase<FutureNodeSerialized> {
    readonly system: StarSystemCoordinates;

    readonly progress: number;

    private state: FutureNodeSerialized["state"];

    constructor(system: StarSystemCoordinates, progress: number, state: FutureNodeSerialized["state"]) {
        this.system = system;
        this.progress = progress;
        this.state = state;
    }

    isCompleted(): boolean {
        return this.state === "done";
    }

    updateState(): void {
        if (this.state === "done") {
            return;
        }
        this.state = "done";
    }

    equals(other: MissionNode): boolean {
        return (
            other instanceof FutureNode &&
            starSystemCoordinatesEquals(this.system, other.system) &&
            this.progress === other.progress
        );
    }

    describe(): string {
        return "Future node";
    }

    describeNextTask(): string {
        return "Finish future node";
    }

    getTargetSystems(): Array<StarSystemCoordinates> {
        return [this.system];
    }

    getGuidanceTargetObjectIds(): Array<UniverseObjectId> {
        return [];
    }

    serialize(): FutureNodeSerialized {
        return {
            type: "future_module_node",
            system: this.system,
            payload: { progress: this.progress },
            state: this.state,
        };
    }
}

describe("mission save compatibility", () => {
    const { system } = getLoneStarSystem();
    const starId: UniverseObjectId = {
        systemCoordinates: system.coordinates,
        idInSystem: system.stellarObjects[0].id,
    };

    let backend: UniverseBackend;
    let missions: MissionService;

    beforeEach(() => {
        backend = new UniverseBackend(new SystemEntityBackend());
        backend.registerAuthoredSystem(system);
        missions = new MissionService();
    });

    it("keeps existing string discriminators and migrates legacy numeric discriminators", () => {
        const legacyMission = {
            missionGiver: starId,
            reward: 1200,
            type: 0,
            tree: {
                type: 1003,
                activeChildIndex: 1,
                children: [
                    { type: 0, objectId: starId, state: 2 },
                    { type: 0, objectId: starId, state: 1 },
                ],
            },
        };
        const parsed = MissionSerializedSchema.parse(legacyMission);
        expect(parsed.type).toBe("sightSeeingFlyBy");
        expect(parsed.tree.type).toBe("sequence");
        expect(parsed.tree).toMatchObject({
            type: "sequence",
            activeChildIndex: 1,
            children: [
                { type: "fly_by", state: 2 },
                { type: "fly_by", state: 1 },
            ],
        });

        const result = missions.deserializeMission(parsed, backend);
        expect(result.type).toBe("available");
        if (result.type !== "available") {
            throw new Error("Expected mission to restore");
        }
        const serialized = result.mission.serialize();
        expect(serialized.type).toBe("sightSeeingFlyBy");
        expect(serialized.tree).toMatchObject({
            type: "sequence",
            activeChildIndex: 1,
            children: [
                { type: "fly_by", state: "closeEnough" },
                { type: "fly_by", state: "tooFarInSystem" },
            ],
        });

        expect(MissionSerializedSchema.parse({ ...legacyMission, type: 2 }).type).toBe("sightSeeingAsteroidField");
        expect(MissionSerializedSchema.parse({ ...legacyMission, type: 1 }).type).toBe("sightSeeingTerminatorLanding");
    });

    it("preserves unknown module payloads through structural parsing and player save/load", () => {
        const mixedMission: MissionSerialized = {
            missionGiver: starId,
            reward: 999,
            type: "sightSeeingFlyBy",
            tree: {
                type: "and",
                check: "preserve",
                children: [
                    {
                        type: "fly_by",
                        objectId: starId,
                        state: "notInSystem",
                    },
                    {
                        type: "future_module_node",
                        system: system.coordinates,
                        payload: { progress: 3, extra: ["keep", { nested: true }] },
                        state: "idle",
                    },
                ],
            },
        };

        const parsed = MissionSerializedSchema.parse(mixedMission);
        expect(parsed.tree).toMatchObject({
            type: "and",
            check: "preserve",
            children: [
                { type: "fly_by", state: "notInSystem" },
                {
                    type: "future_module_node",
                    system: system.coordinates,
                    payload: { progress: 3, extra: ["keep", { nested: true }] },
                    state: "idle",
                },
            ],
        });

        const savedPlayer = Player.Serialize(Player.Default(backend, missions));
        const serializedPlayer = {
            ...savedPlayer,
            currentMissions: [mixedMission],
        };
        const parsedPlayer = SerializedPlayerSchema.parse(serializedPlayer);
        expect(parsedPlayer.currentMissions[0]).toEqual(mixedMission);

        const player = Player.Deserialize(parsedPlayer, backend, missions);
        // The AND mission is not partially executed: its fly_by child does not complete the mission alone.
        expect(player.currentMissions).toEqual([]);
        expect(player.completedMissions).toEqual([]);
        expect(player.getBalance()).toBe(Player.DEFAULT_BALANCE);
        expect(player.unavailableCurrentMissions).toEqual([mixedMission]);

        const resaved = Player.Serialize(player);
        expect(resaved.currentMissions).toEqual([mixedMission]);
        expect(resaved.completedMissions).toEqual([]);
        expect(resaved.balance).toBe(Player.DEFAULT_BALANCE);
    });

    it("restores a previously unavailable mission after its module registers again", () => {
        const tree = {
            type: "sequence",
            activeChildIndex: 1,
            children: [
                { type: "fly_by", objectId: starId, state: "closeEnough" },
                {
                    type: "future_module_node",
                    system: system.coordinates,
                    payload: { progress: 7 },
                    state: "idle",
                },
            ],
        };
        const missionSerialized: MissionSerialized = {
            missionGiver: starId,
            reward: 2500,
            type: "sightSeeingFlyBy",
            tree,
        };

        const savedPlayer = Player.Serialize(Player.Default(backend, missions));
        const unavailablePlayer = Player.Deserialize(
            { ...savedPlayer, currentMissions: [missionSerialized] },
            backend,
            missions,
        );
        expect(unavailablePlayer.currentMissions).toEqual([]);
        expect(unavailablePlayer.unavailableCurrentMissions).toEqual([missionSerialized]);

        missions.registerNodeType("future_module_node", {
            schema: FutureNodeSchema,
            deserialize: (data) => new FutureNode(data.system, data.payload.progress, data.state),
        });

        const restoredPlayer = Player.Deserialize(Player.Serialize(unavailablePlayer), backend, missions);
        expect(restoredPlayer.unavailableCurrentMissions).toEqual([]);
        expect(restoredPlayer.currentMissions).toHaveLength(1);
        const restoredMission = restoredPlayer.currentMissions[0];
        if (restoredMission === undefined) {
            throw new Error("Expected restored mission");
        }
        expect(restoredMission.missionType).toBe("sightSeeingFlyBy");
        expect(restoredMission.isCompleted()).toBe(false);
        expect(restoredMission.serialize().tree).toEqual(tree);
        expect(restoredPlayer.getBalance()).toBe(Player.DEFAULT_BALANCE);
    });

    it("does not treat malformed registered payloads as successful missions", () => {
        missions.registerNodeType("future_module_node", {
            schema: FutureNodeSchema,
            deserialize: (data) => new FutureNode(data.system, data.payload.progress, data.state),
        });
        const malformed = MissionSerializedSchema.parse({
            missionGiver: starId,
            reward: 100,
            type: "sightSeeingFlyBy",
            tree: {
                type: "future_module_node",
                system: system.coordinates,
                payload: { progress: "broken" },
                state: "idle",
            },
        });
        const result = missions.deserializeMission(malformed, backend);
        expect(result).toMatchObject({
            type: "unavailable",
            reason: "invalidPayload",
            discriminator: "future_module_node",
        });
        expect(result.type === "available" ? result.mission.isCompleted() : false).toBe(false);
    });

    it("does not rewrite children inside unknown module payloads during legacy migration", () => {
        const mission = {
            missionGiver: starId,
            reward: 500,
            type: "sightSeeingFlyBy",
            tree: {
                type: "and",
                children: [
                    {
                        type: "future_module_node",
                        children: [{ type: 2, label: "opaque" }],
                        payload: { keep: true },
                    },
                ],
            },
        };
        const parsed = MissionSerializedSchema.parse(mission);
        expect(parsed.tree).toEqual(mission.tree);
    });

    it.each(["fly_by", "terminator_landing"] as const)(
        "treats a core %s node with a missing target as unavailable",
        (nodeType) => {
            const missingTargetMission = MissionSerializedSchema.parse({
                missionGiver: starId,
                reward: 700,
                type: "sightSeeingFlyBy",
                tree: {
                    type: nodeType,
                    objectId: { systemCoordinates: system.coordinates, idInSystem: "gone" },
                    state: "notInSystem",
                },
            });
            expect(missions.deserializeMission(missingTargetMission, backend)).toMatchObject({
                type: "unavailable",
                reason: "missingTarget",
                discriminator: nodeType,
            });
        },
    );

    it("propagates a missing target inside a logical node without restoring siblings", () => {
        const mission = MissionSerializedSchema.parse({
            missionGiver: starId,
            reward: 700,
            type: "sightSeeingFlyBy",
            tree: {
                type: "and",
                children: [
                    { type: "fly_by", objectId: starId, state: "notInSystem" },
                    {
                        type: "terminator_landing",
                        objectId: { systemCoordinates: system.coordinates, idInSystem: "gone" },
                        state: "notInSystem",
                    },
                ],
            },
        });
        expect(missions.deserializeMission(mission, backend)).toMatchObject({
            type: "unavailable",
            reason: "missingTarget",
            discriminator: "terminator_landing",
        });
    });

    it("preserves the original mission interleaving across save and load", () => {
        const futureMission = (progress: number): MissionSerialized => ({
            missionGiver: starId,
            reward: 100,
            type: "sightSeeingFlyBy",
            tree: {
                type: "future_module_node",
                system: system.coordinates,
                payload: { progress },
                state: "idle",
            },
        });
        const flyByMission = (state: "notInSystem" | "closeEnough"): MissionSerialized => ({
            missionGiver: starId,
            reward: 200,
            type: "sightSeeingFlyBy",
            tree: { type: "fly_by", objectId: starId, state },
        });

        const savedPlayer = Player.Serialize(Player.Default(backend, missions));
        const currentMissions = [
            futureMission(0),
            flyByMission("notInSystem"),
            futureMission(1),
            flyByMission("closeEnough"),
        ];
        const player = Player.Deserialize({ ...savedPlayer, currentMissions }, backend, missions);
        expect(player.currentMissions).toHaveLength(2);
        expect(player.unavailableCurrentMissions).toHaveLength(2);
        expect(Player.Serialize(player).currentMissions).toEqual(currentMissions);
    });

    it("preserves unavailable missions when copying a player", () => {
        const unavailableMission: MissionSerialized = {
            missionGiver: starId,
            reward: 300,
            type: "sightSeeingFlyBy",
            tree: {
                type: "future_module_node",
                system: system.coordinates,
                payload: { progress: 5 },
                state: "idle",
            },
        };
        const savedPlayer = Player.Serialize(Player.Default(backend, missions));
        const source = Player.Deserialize(
            {
                ...savedPlayer,
                currentMissions: [unavailableMission],
                completedMissions: [unavailableMission],
            },
            backend,
            missions,
        );
        const target = Player.Default(backend, missions);
        target.copyFrom(source, backend);
        expect(target.currentMissions).toEqual([]);
        expect(target.completedMissions).toEqual([]);
        expect(target.unavailableCurrentMissions).toEqual([unavailableMission]);
        expect(target.unavailableCompletedMissions).toEqual([unavailableMission]);
    });

    it("preserves malformed registered payloads through player save and load", () => {
        missions.registerNodeType("future_module_node", {
            schema: FutureNodeSchema,
            deserialize: (data) => new FutureNode(data.system, data.payload.progress, data.state),
        });
        const malformed = MissionSerializedSchema.parse({
            missionGiver: starId,
            reward: 100,
            type: "sightSeeingFlyBy",
            tree: {
                type: "future_module_node",
                system: system.coordinates,
                payload: { progress: "broken" },
                state: "idle",
            },
        });
        const savedPlayer = Player.Serialize(Player.Default(backend, missions));
        const player = Player.Deserialize({ ...savedPlayer, currentMissions: [malformed] }, backend, missions);
        expect(player.currentMissions).toEqual([]);
        expect(player.completedMissions).toEqual([]);
        expect(player.unavailableCurrentMissions).toEqual([malformed]);
        expect(Player.Serialize(player).currentMissions).toEqual([malformed]);
        expect(player.getBalance()).toBe(Player.DEFAULT_BALANCE);
    });

    it("builds a mission object only from the requested type string", () => {
        const node = new FutureNode(system.coordinates, 1, "idle");
        const mission = new Mission(node, 100, starId, "customCategory");
        expect(mission.serialize().type).toBe("customCategory");
    });
});
