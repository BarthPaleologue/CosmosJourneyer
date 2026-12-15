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

import { Observable } from "@babylonjs/core/Misc/observable";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import { serializeUniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { StarSystemCoordinates, UniverseObjectId } from "@cosmos-journeyer/universe-model";

import type { SpaceDiscoveryData } from "@/backend/encyclopaedia/encyclopaediaGalactica";
import type { MissionSerialized } from "@/backend/missions/missionSerialized";
import type { CompletedTutorials, Itinerary, SerializedPlayer } from "@/backend/player/serializedPlayer";
import type { SerializedComponent } from "@/backend/spaceship/serializedComponents/component";
import { getDefaultSerializedSpaceship } from "@/backend/spaceship/serializedSpaceship";
import type { SerializedSpaceship } from "@/backend/spaceship/serializedSpaceship";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { Mission, MissionRestorationService } from "@/frontend/missions/mission";
import type { Spaceship } from "@/frontend/spaceship/spaceship";

/**
 * @param mission Serialized mission to copy.
 * @returns A deep copy safe to keep outside the executable mission list.
 */
function cloneSerializedMission(mission: DeepReadonly<MissionSerialized>): DeepReadonly<MissionSerialized> {
    const copy: DeepReadonly<MissionSerialized> = structuredClone(mission);
    return copy;
}

type DeserializedMissionList = {
    readonly available: Array<{ readonly mission: Mission; readonly index: number }>;
    readonly unavailable: Array<{ readonly serialized: DeepReadonly<MissionSerialized>; readonly index: number }>;
};

/**
 * Splits saved missions into executable missions and opaque unavailable payloads, retaining original positions.
 * @param serializedMissions Saved mission entries.
 * @param universeBackend Universe lookup for mission node targets.
 * @param missions Mission service used to reconstruct nodes.
 * @returns Available runtime missions and preserved unavailable serialized payloads with source indices.
 */
function deserializeMissionList(
    serializedMissions: ReadonlyArray<DeepReadonly<MissionSerialized>>,
    universeBackend: UniverseBackend,
    missions: MissionRestorationService,
): DeserializedMissionList {
    const available: Array<{ readonly mission: Mission; readonly index: number }> = [];
    const unavailable: Array<{ readonly serialized: DeepReadonly<MissionSerialized>; readonly index: number }> = [];
    for (const [index, serializedMission] of serializedMissions.entries()) {
        const result = missions.deserializeMission(serializedMission, universeBackend);
        if (result.type === "available") {
            available.push({ mission: result.mission, index });
        } else {
            console.warn(
                `Preserving unavailable mission (${result.reason}, ${result.discriminator}): ${result.detail}`,
            );
            unavailable.push({ serialized: cloneSerializedMission(serializedMission), index });
        }
    }
    return { available, unavailable };
}

/**
 * Serializes executable and unavailable missions back into their original interleaving.
 * @param missions Executable missions.
 * @param unavailable Unavailable serialized missions.
 * @param unavailableIndices Original indices of unavailable missions.
 * @param positions Original indices of executable missions.
 * @returns Mission entries ordered by original position, with newly added missions appended.
 */
function serializeMissionCollection(
    missions: ReadonlyArray<Mission>,
    unavailable: ReadonlyArray<DeepReadonly<MissionSerialized>>,
    unavailableIndices: ReadonlyArray<number>,
    positions: WeakMap<Mission, number>,
): Array<MissionSerialized> {
    const entries: Array<{
        readonly mission: MissionSerialized;
        readonly position: number;
        readonly tieBreaker: number;
    }> = [];

    missions.forEach((mission, order) => {
        entries.push({
            mission: mission.serialize(),
            position: positions.get(mission) ?? Number.POSITIVE_INFINITY,
            tieBreaker: order,
        });
    });
    unavailable.forEach((mission, order) => {
        entries.push({
            mission: cloneSerializedMission(mission),
            position: unavailableIndices[order] ?? Number.POSITIVE_INFINITY,
            tieBreaker: missions.length + order,
        });
    });

    return entries
        .toSorted((a, b) => a.position - b.position || a.tieBreaker - b.tieBreaker)
        .map((entry) => entry.mission);
}

export class Player {
    uuid: string;
    #name: string;
    #balance: number;
    creationDate: Date;
    timePlayedSeconds: number;

    visitedSystemHistory: Array<DeepReadonly<StarSystemCoordinates>> = [];

    discoveries: {
        local: Array<DeepReadonly<SpaceDiscoveryData>>;
        uploaded: Array<DeepReadonly<SpaceDiscoveryData>>;
    };

    private readonly visitedObjects = new Set<string>();

    private readonly missions: MissionRestorationService;

    private readonly currentMissionPositions = new WeakMap<Mission, number>();
    private readonly completedMissionPositions = new WeakMap<Mission, number>();
    private readonly unavailableCurrentMissionIndices: Array<number> = [];
    private readonly unavailableCompletedMissionIndices: Array<number> = [];

    currentItinerary: DeepReadonly<Itinerary> | null;
    systemBookmarks: Array<DeepReadonly<StarSystemCoordinates>>;

    currentMissions: Array<Mission> = [];
    completedMissions: Array<Mission> = [];

    /** Saved mission data whose node types or targets are currently unavailable. */
    unavailableCurrentMissions: Array<DeepReadonly<MissionSerialized>> = [];
    unavailableCompletedMissions: Array<DeepReadonly<MissionSerialized>> = [];

    serializedSpaceships: Array<DeepReadonly<SerializedSpaceship>> = [];
    instancedSpaceships: Array<Spaceship> = [];

    spareSpaceshipComponents: Set<DeepReadonly<SerializedComponent>>;

    tutorials: CompletedTutorials;

    static DEFAULT_NAME = "Python";
    static DEFAULT_BALANCE = 10_000;

    readonly onNameChangedObservable = new Observable<string>();
    readonly onBalanceChangedObservable = new Observable<number>();

    private constructor(
        serializedPlayer: DeepReadonly<SerializedPlayer>,
        universeBackend: UniverseBackend,
        missions: MissionRestorationService,
    ) {
        this.missions = missions;
        this.uuid = serializedPlayer.uuid;

        this.#name = serializedPlayer.name;
        this.#balance = serializedPlayer.balance;

        this.creationDate = new Date(serializedPlayer.creationDate);

        this.timePlayedSeconds = serializedPlayer.timePlayedSeconds;

        this.visitedSystemHistory = serializedPlayer.visitedSystemHistory.map((coords) => structuredClone(coords));

        this.discoveries = {
            local: serializedPlayer.discoveries.local.map((discovery) => structuredClone(discovery)),
            uploaded: serializedPlayer.discoveries.uploaded.map((discovery) => structuredClone(discovery)),
        };

        for (const discovery of this.discoveries.local.concat(this.discoveries.uploaded)) {
            this.visitedObjects.add(serializeUniverseObjectId(discovery.objectId));
        }

        this.currentItinerary = structuredClone(serializedPlayer.currentItinerary);
        this.systemBookmarks = serializedPlayer.systemBookmarks.map((coords) => structuredClone(coords));

        const currentMissions = deserializeMissionList(serializedPlayer.currentMissions, universeBackend, missions);
        this.currentMissions = currentMissions.available.map(({ mission, index }) => {
            this.currentMissionPositions.set(mission, index);
            return mission;
        });
        this.unavailableCurrentMissions = currentMissions.unavailable.map(({ serialized }) => serialized);
        this.unavailableCurrentMissionIndices.push(...currentMissions.unavailable.map(({ index }) => index));

        const completedMissions = deserializeMissionList(serializedPlayer.completedMissions, universeBackend, missions);
        this.completedMissions = completedMissions.available.map(({ mission, index }) => {
            this.completedMissionPositions.set(mission, index);
            return mission;
        });
        this.unavailableCompletedMissions = completedMissions.unavailable.map(({ serialized }) => serialized);
        this.unavailableCompletedMissionIndices.push(...completedMissions.unavailable.map(({ index }) => index));

        this.serializedSpaceships = [...serializedPlayer.spaceShips];

        this.spareSpaceshipComponents = new Set(serializedPlayer.spareSpaceshipComponents);

        this.tutorials = serializedPlayer.tutorials;
    }

    /**
     * Returns true if the player has visited the given object, false otherwise.
     * @param objectId The object to check if the player has visited it.
     * @returns True if the object is visited, false if it is not.
     */
    hasVisitedObject(objectId: UniverseObjectId): boolean {
        return this.visitedObjects.has(serializeUniverseObjectId(objectId));
    }

    /**
     * Adds the given object to the list of visited objects if it is not already in the list.
     * @param objectId The object to add to the list of visited objects.
     * @returns True if the object was added, false if it was already in the list.
     */
    addVisitedObjectIfNew(objectId: UniverseObjectId): boolean {
        if (this.hasVisitedObject(objectId)) {
            return false;
        }
        this.visitedObjects.add(serializeUniverseObjectId(objectId));
        this.discoveries.local.push({
            objectId,
            discoveryTimestamp: Date.now(),
            explorerName: this.getName(),
        });

        return true;
    }

    public static Default(universeBackend: UniverseBackend, missions: MissionRestorationService): Player {
        return new Player(
            {
                uuid: crypto.randomUUID(),
                name: Player.DEFAULT_NAME,
                balance: Player.DEFAULT_BALANCE,
                creationDate: new Date().toISOString(),
                timePlayedSeconds: 0,
                visitedSystemHistory: [],
                discoveries: { uploaded: [], local: [] },
                currentItinerary: null,
                systemBookmarks: [],
                currentMissions: [],
                completedMissions: [],
                spaceShips: [getDefaultSerializedSpaceship()],
                spareSpaceshipComponents: [],
                tutorials: {
                    flightCompleted: false,
                    stationLandingCompleted: false,
                    planetaryLandingCompleted: false,
                    starMapCompleted: false,
                    fuelScoopingCompleted: false,
                },
            },
            universeBackend,
            missions,
        );
    }

    public static Deserialize(
        serializedPlayer: DeepReadonly<SerializedPlayer>,
        universeBackend: UniverseBackend,
        missions: MissionRestorationService,
    ): Player {
        return new Player(serializedPlayer, universeBackend, missions);
    }

    public static Serialize(player: Player): SerializedPlayer {
        const spaceshipSnapshots = player.serializedSpaceships.map(({ id, name, type, components }) =>
            structuredClone<SerializedSpaceship>({
                id,
                name,
                type,
                components: { primary: components.primary, optional: [...components.optional] },
            }),
        );

        return {
            uuid: player.uuid,
            name: player.getName(),
            balance: player.getBalance(),
            creationDate: player.creationDate.toISOString(),
            timePlayedSeconds: Math.round(player.timePlayedSeconds),
            visitedSystemHistory: player.visitedSystemHistory.map((coords) => structuredClone(coords)),
            discoveries: {
                local: player.discoveries.local.map((discovery) => structuredClone(discovery)),
                uploaded: player.discoveries.uploaded.map((discovery) => structuredClone(discovery)),
            },
            currentItinerary: player.currentItinerary !== null ? [...player.currentItinerary] : null,
            systemBookmarks: player.systemBookmarks.map((coords) => structuredClone(coords)),
            currentMissions: serializeMissionCollection(
                player.currentMissions,
                player.unavailableCurrentMissions,
                player.unavailableCurrentMissionIndices,
                player.currentMissionPositions,
            ),
            completedMissions: serializeMissionCollection(
                player.completedMissions,
                player.unavailableCompletedMissions,
                player.unavailableCompletedMissionIndices,
                player.completedMissionPositions,
            ),
            spaceShips: spaceshipSnapshots.concat(player.instancedSpaceships.map((spaceship) => spaceship.serialize())),
            spareSpaceshipComponents: Array.from(player.spareSpaceshipComponents),
            tutorials: structuredClone(player.tutorials),
        };
    }

    /**
     * Performs a deep copy of the player
     * @param player the player to copy from
     * @param universeBackend Backend used to resolve and copy player system data.
     */
    public copyFrom(player: Player, universeBackend: UniverseBackend): void {
        this.uuid = player.uuid;
        this.setName(player.getName());
        this.setBalance(player.getBalance());
        this.creationDate = new Date(player.creationDate);
        this.timePlayedSeconds = player.timePlayedSeconds;
        this.visitedSystemHistory = player.visitedSystemHistory.map((system) => structuredClone(system));

        this.discoveries = {
            local: player.discoveries.local.map((objectId) => structuredClone(objectId)),
            uploaded: player.discoveries.uploaded.map((objectId) => structuredClone(objectId)),
        };
        this.visitedObjects.clear();
        for (const objectId of player.visitedObjects) {
            this.visitedObjects.add(objectId);
        }

        this.currentItinerary = player.currentItinerary !== null ? [...player.currentItinerary] : null;
        this.systemBookmarks = player.systemBookmarks.map((system) => structuredClone(system));
        const currentMissions = deserializeMissionList(
            serializeMissionCollection(
                player.currentMissions,
                player.unavailableCurrentMissions,
                player.unavailableCurrentMissionIndices,
                player.currentMissionPositions,
            ),
            universeBackend,
            this.missions,
        );
        this.currentMissions = currentMissions.available.map(({ mission, index }) => {
            this.currentMissionPositions.set(mission, index);
            return mission;
        });
        this.unavailableCurrentMissions = currentMissions.unavailable.map(({ serialized }) => serialized);
        this.unavailableCurrentMissionIndices.length = 0;
        this.unavailableCurrentMissionIndices.push(...currentMissions.unavailable.map(({ index }) => index));

        const completedMissions = deserializeMissionList(
            serializeMissionCollection(
                player.completedMissions,
                player.unavailableCompletedMissions,
                player.unavailableCompletedMissionIndices,
                player.completedMissionPositions,
            ),
            universeBackend,
            this.missions,
        );
        this.completedMissions = completedMissions.available.map(({ mission, index }) => {
            this.completedMissionPositions.set(mission, index);
            return mission;
        });
        this.unavailableCompletedMissions = completedMissions.unavailable.map(({ serialized }) => serialized);
        this.unavailableCompletedMissionIndices.length = 0;
        this.unavailableCompletedMissionIndices.push(...completedMissions.unavailable.map(({ index }) => index));

        this.serializedSpaceships = player.serializedSpaceships.map((spaceship) => structuredClone(spaceship));
        this.instancedSpaceships = [...player.instancedSpaceships];
        this.spareSpaceshipComponents = structuredClone(player.spareSpaceshipComponents);
        this.tutorials = structuredClone(player.tutorials);
    }

    public setName(name: string): void {
        this.#name = name;
        this.onNameChangedObservable.notifyObservers(name);
    }

    public getName(): string {
        return this.#name;
    }

    public setBalance(balance: number): void {
        this.#balance = balance;
        this.onBalanceChangedObservable.notifyObservers(balance);
    }

    public getBalance(): number {
        return this.#balance;
    }

    public pay(amount: number): void {
        this.setBalance(this.getBalance() - amount);
    }

    public earn(amount: number): void {
        this.setBalance(this.getBalance() + amount);
    }
}
