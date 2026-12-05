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

import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { lightYears, lightYearsToMeters } from "@cosmos-journeyer/physics";
import { assertUnreachable } from "@cosmos-journeyer/typescript";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";
import { starSystemCoordinatesEquals, universeObjectIdEquals } from "@cosmos-journeyer/universe-model";
import type {
    OrbitalObjectType,
    StarSystemCoordinates,
    StarSystemModel,
    UniverseObjectId,
} from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import { FlyByState } from "@/backend/missions/missionFlyByNodeSerialized";
import type { MissionFlyByNodeSerialized } from "@/backend/missions/missionFlyByNodeSerialized";
import type { UniverseBackend } from "@/backend/universe/universeBackend";

import { wrapVector3 } from "@/frontend/helpers/algebra";
import { getOrbitalObjectTypeToI18nString } from "@/frontend/helpers/orbitalObject";
import type { SystemObject } from "@/frontend/universe/systemObject";

import { parseDistance } from "@/utils/strings/parseToStrings";

import { getFractalAnomalyPlacement } from "@/modules/fractalAnomalies/proceduralGeneration/fractalEntityGenerator";

import { getGoToSystemInstructions } from "../../../common";
import type { MissionContext } from "../../../missionContext";
import type { MissionNode } from "../../missionNode";
import type { MissionNodeBase } from "../../missionNodeBase";

interface FlyBySystem {
    readonly model: DeepReadonly<StarSystemModel>;
    getOrbitalObjectById(id: string): { type: OrbitalObjectType } | undefined;
    getSystemObjectById(id: string): SystemObject | undefined;
}
type FlyByContext = { currentSystem: FlyBySystem; playerPosition: Vector3 };

/**
 * Node used to describe a fly-by mission around a target object
 */
export class MissionFlyByNode implements MissionNodeBase<MissionFlyByNodeSerialized> {
    private state: FlyByState = FlyByState.NOT_IN_SYSTEM;

    private readonly objectId: UniverseObjectId;

    private readonly targetSystemCoordinates: StarSystemCoordinates;

    constructor(objectId: UniverseObjectId) {
        this.objectId = objectId;
        this.targetSystemCoordinates = objectId.systemCoordinates;
    }

    /**
     * Set the state of the fly-by mission. Useful when deserializing an ongoing mission.
     * @param state The state of the mission
     */
    public setState(state: FlyByState): void {
        this.state = state;
    }

    isCompleted(): boolean {
        return this.state === FlyByState.CLOSE_ENOUGH;
    }

    equals(other: MissionNode): boolean {
        if (!(other instanceof MissionFlyByNode)) {
            return false;
        }
        return universeObjectIdEquals(this.objectId, other.objectId);
    }

    updateState(context: FlyByContext): void {
        if (this.isCompleted()) {
            return;
        }

        const currentSystem = context.currentSystem;
        const currentSystemModel = currentSystem.model;

        // Skip if the current system is not the one we are looking for
        if (!starSystemCoordinatesEquals(currentSystemModel.coordinates, this.targetSystemCoordinates)) {
            this.state = FlyByState.NOT_IN_SYSTEM;
            return;
        }

        const targetObject = currentSystem.getSystemObjectById(this.objectId.idInSystem);
        if (targetObject === undefined) {
            return;
        }

        const playerPosition = context.playerPosition;

        const distance = Vector3.Distance(playerPosition, targetObject.getTransform().getAbsolutePosition());

        const orbitalType = currentSystem.getOrbitalObjectById(this.objectId.idInSystem)?.type;
        const thresholdMultiplier = orbitalType === "neutronStar" ? 70_000 : orbitalType === "blackHole" ? 10 : 3;

        const distanceThreshold = targetObject.getBoundingRadius() * thresholdMultiplier;

        if (distance < distanceThreshold) {
            this.state = FlyByState.CLOSE_ENOUGH;
        } else {
            this.state = FlyByState.TOO_FAR_IN_SYSTEM;
        }
    }

    describe(originSystemCoordinates: StarSystemCoordinates, universeBackend: UniverseBackend, t: TFunction): string {
        const distanceLy = lightYears(
            Vector3.Distance(
                wrapVector3(universeBackend.getSystemGalacticPosition(originSystemCoordinates)),
                wrapVector3(universeBackend.getSystemGalacticPosition(this.targetSystemCoordinates)),
            ),
        );
        const objectModel = universeBackend.getObjectModel(this.objectId);
        const systemModel = universeBackend.getSystemContentModelAt(this.targetSystemCoordinates);
        if (
            objectModel === null ||
            systemModel === null ||
            (objectModel.type === "systemEntity" && getFractalAnomalyPlacement(objectModel.object) === null)
        ) {
            return "ERROR: object or system model is null";
        }
        return t("missions:sightseeing:describeFlyBy", {
            objectType:
                objectModel.type === "orbitalObject"
                    ? getOrbitalObjectTypeToI18nString(objectModel.object, t)
                    : t("objectTypes:anomaly"),
            systemName: systemModel.system.name,
            distance: distanceLy > 0 ? parseDistance(lightYearsToMeters(distanceLy), t) : t("missions:common:here"),
        });
    }

    describeNextTask(
        context: MissionContext,
        keyboardLayout: Map<string, string>,
        universeBackend: UniverseBackend,
        t: TFunction,
    ): string {
        if (this.isCompleted()) {
            return t("missions:flyBy:missionCompleted");
        }

        const targetObject = universeBackend.getObjectModel(this.objectId);
        if (targetObject === null) {
            return "ERROR: target object is null";
        }

        switch (this.state) {
            case FlyByState.NOT_IN_SYSTEM:
                return getGoToSystemInstructions(
                    context,
                    this.targetSystemCoordinates,
                    keyboardLayout,
                    universeBackend,
                    t,
                );
            case FlyByState.TOO_FAR_IN_SYSTEM:
                return t("missions:common:getCloserToTarget", {
                    objectName: targetObject.object.name,
                });
            case FlyByState.CLOSE_ENOUGH:
                return t("missions:flyBy:missionCompleted");
            default:
                return assertUnreachable(this.state);
        }
    }

    getTargetSystems(): Array<StarSystemCoordinates> {
        return [this.targetSystemCoordinates];
    }

    getGuidanceTargetObjectIds(): Array<UniverseObjectId> {
        return [this.objectId];
    }

    serialize(): MissionFlyByNodeSerialized {
        return {
            type: "fly_by",
            objectId: this.objectId,
            state: this.state,
        };
    }
}
