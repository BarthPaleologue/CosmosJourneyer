import { StarSystemCoordinatesSchema, starSystemCoordinatesEquals } from "@cosmos-journeyer/universe-model";
import type { StarSystemCoordinates, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";
import { createInstance } from "i18next";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { MissionNodeSerialized } from "@/backend/missions/missionNodeSerialized";
import { SystemEntityBackend } from "@/backend/systemEntity/systemEntityBackend";
import { UniverseBackend } from "@/backend/universe/universeBackend";

import { MissionService } from "./missionService";
import { MissionAndNode } from "./nodes/logic/missionAndNode";
import { MissionOrNode } from "./nodes/logic/missionOrNode";
import { MissionSequenceNode } from "./nodes/logic/missionSequenceNode";
import { MissionXorNode } from "./nodes/logic/missionXorNode";
import type { MissionNode } from "./nodes/missionNode";
import type { MissionNodeBase } from "./nodes/missionNodeBase";

const TestNodeSchema = z.object({
    type: z.literal("test_node"),
    system: StarSystemCoordinatesSchema,
    step: z.number().int().default(0),
});

type TestNodeSerialized = z.infer<typeof TestNodeSchema>;

class TestNode implements MissionNodeBase<TestNodeSerialized> {
    readonly system: StarSystemCoordinates;

    readonly step: number;

    private completed = false;

    constructor(system: StarSystemCoordinates, step: number) {
        this.system = system;
        this.step = step;
    }

    isCompleted(): boolean {
        return this.completed;
    }

    updateState(): void {
        this.completed = true;
    }

    equals(other: MissionNode): boolean {
        return other instanceof TestNode && starSystemCoordinatesEquals(this.system, other.system);
    }

    describe(): string {
        return "Test node";
    }

    describeNextTask(): string {
        return "Complete test node";
    }

    getTargetSystems(): Array<StarSystemCoordinates> {
        return [this.system];
    }

    getGuidanceTargetObjectIds(): Array<UniverseObjectId> {
        return [];
    }

    serialize(): TestNodeSerialized {
        return { type: "test_node", system: this.system, step: this.step };
    }
}

const coordinates: StarSystemCoordinates = {
    starSectorX: 1,
    starSectorY: 2,
    starSectorZ: 3,
    localX: 0.1,
    localY: 0.2,
    localZ: 0.3,
};

const serializedTestNode = (step: number): MissionNodeSerialized => ({
    type: "test_node",
    system: coordinates,
    step,
});

describe("mission node registry", () => {
    it("registers, validates, and deserializes a custom mission node", () => {
        const missions = new MissionService();
        missions.registerNodeType("test_node", {
            schema: TestNodeSchema,
            deserialize: (data) => new TestNode(data.system, data.step),
        });

        const backend = new UniverseBackend(new SystemEntityBackend());
        const result = missions.deserializeNode(serializedTestNode(4), backend);
        expect(result.type).toBe("node");
        if (result.type === "node") {
            expect(result.node).toBeInstanceOf(TestNode);
            expect(result.node.serialize()).toEqual(serializedTestNode(4));
        }
    });

    it("rejects duplicate node discriminator registrations", () => {
        const missions = new MissionService();
        missions.registerNodeType("test_node", {
            schema: TestNodeSchema,
            deserialize: () => null,
        });

        expect(() => {
            missions.registerNodeType("test_node", {
                schema: TestNodeSchema,
                deserialize: () => null,
            });
        }).toThrow('Mission node type "test_node" is already registered');

        missions.unregisterNodeType("test_node");
        const result = missions.deserializeNode(serializedTestNode(0), new UniverseBackend(new SystemEntityBackend()));
        expect(result).toMatchObject({ type: "unavailable", reason: "unknownType", discriminator: "test_node" });
    });

    it("reports a throwing schema parse as an invalid payload without invoking the deserializer", () => {
        const missions = new MissionService();
        const deserialize = vi.fn(() => null);
        missions.registerNodeType("throwing_node", {
            schema: z.object({ type: z.literal("throwing_node") }).refine(() => {
                throw new Error("schema exploded");
            }),
            deserialize,
        });

        const result = missions.deserializeNode(
            { type: "throwing_node" },
            new UniverseBackend(new SystemEntityBackend()),
        );
        expect(result).toMatchObject({ type: "unavailable", reason: "invalidPayload", discriminator: "throwing_node" });
        if (result.type === "unavailable") {
            expect(result.detail).toContain("schema exploded");
        }
        expect(deserialize).not.toHaveBeenCalled();
    });

    it("validates malformed module payloads before invoking the deserializer", () => {
        const missions = new MissionService();
        const deserialize = vi.fn(() => null);
        missions.registerNodeType("test_node", {
            schema: TestNodeSchema,
            deserialize,
        });

        const backend = new UniverseBackend(new SystemEntityBackend());
        const malformedNode: MissionNodeSerialized = {
            type: "test_node",
            system: coordinates,
            step: "not-a-number",
        };
        const result = missions.deserializeNode(malformedNode, backend);

        expect(result.type).toBe("unavailable");
        if (result.type === "unavailable") {
            expect(result.reason).toBe("invalidPayload");
            expect(result.discriminator).toBe("test_node");
        }
        expect(deserialize).not.toHaveBeenCalled();
    });

    it("distinguishes unknown node types and unavailable targets", () => {
        const missions = new MissionService();
        missions.registerNodeType("test_node", {
            schema: TestNodeSchema,
            deserialize: () => null,
        });
        const backend = new UniverseBackend(new SystemEntityBackend());

        const unknown = missions.deserializeNode({ type: "future_node", payload: { value: 1 } }, backend);
        expect(unknown).toMatchObject({ type: "unavailable", reason: "unknownType", discriminator: "future_node" });

        const missingTarget = missions.deserializeNode(serializedTestNode(0), backend);
        expect(missingTarget).toMatchObject({
            type: "unavailable",
            reason: "missingTarget",
            discriminator: "test_node",
        });
    });

    it("composes custom nodes with every core logical operator", () => {
        const missions = new MissionService();
        missions.registerNodeType("test_node", {
            schema: TestNodeSchema,
            deserialize: (data) => new TestNode(data.system, data.step),
        });
        const backend = new UniverseBackend(new SystemEntityBackend());

        const children = [serializedTestNode(1), serializedTestNode(2)];
        const trees: Array<MissionNodeSerialized> = [
            { type: "and", children },
            { type: "or", children },
            { type: "xor", children },
            { type: "sequence", activeChildIndex: 1, children },
        ];

        const expectedNodes = [MissionAndNode, MissionOrNode, MissionXorNode, MissionSequenceNode];
        for (const [index, tree] of trees.entries()) {
            const result = missions.deserializeNode(tree, backend);
            expect(result.type).toBe("node");
            if (result.type !== "node") {
                throw new Error("Expected node");
            }
            expect(result.node).toBeInstanceOf(expectedNodes[index]);
            expect(result.node.serialize()).toEqual(tree);
        }

        const sequenceTree = trees[3];
        if (sequenceTree === undefined) {
            throw new Error("Expected sequence tree");
        }
        const sequenceResult = missions.deserializeNode(sequenceTree, backend);
        if (sequenceResult.type !== "node" || !(sequenceResult.node instanceof MissionSequenceNode)) {
            throw new Error("Expected sequence");
        }
        expect(sequenceResult.node.serialize().activeChildIndex).toBe(1);
    });

    it("propagates unavailable children instead of dropping them from logical nodes", () => {
        const missions = new MissionService();
        missions.registerNodeType("test_node", {
            schema: TestNodeSchema,
            deserialize: (data) => new TestNode(data.system, data.step),
        });
        const backend = new UniverseBackend(new SystemEntityBackend());

        const tree: MissionNodeSerialized = {
            type: "and",
            children: [serializedTestNode(0), { type: "missing_module_node", payload: { kept: true } }],
        };
        const result = missions.deserializeNode(tree, backend);
        expect(result).toMatchObject({
            type: "unavailable",
            reason: "unknownType",
            discriminator: "missing_module_node",
        });
    });

    it("resolves registered mission categories and falls back safely for unavailable ones", async () => {
        const missions = new MissionService();
        missions.registerType("customCategory", { translationKey: "module/test:category" });
        const i18n = createInstance();
        await i18n.init({
            lng: "en-US",
            resources: {
                "en-US": {
                    "module/test": { category: "Custom category" },
                },
            },
        });
        const t: TFunction = i18n.getFixedT("en-US");

        expect(missions.getMissionTypeString("customCategory", t)).toBe("Custom category");
        expect(missions.getMissionTypeString("missingCategory", t)).toBe("missingCategory");
        expect(() => {
            missions.registerType("customCategory", { translationKey: "module/test:category" });
        }).toThrow('Mission type "customCategory" is already registered');
        missions.unregisterType("customCategory");
        expect(missions.getMissionTypeString("customCategory", t)).toBe("customCategory");
    });
});
