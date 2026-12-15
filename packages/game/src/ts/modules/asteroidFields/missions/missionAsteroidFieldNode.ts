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
import type { StarSystemCoordinates, StarSystemModel, UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import type { UniverseBackend } from "@/backend/universe/universeBackend";

import { wrapVector3 } from "@/frontend/helpers/algebra";
import { getGoToSystemInstructions } from "@/frontend/missions/common";
import type { MissionContext } from "@/frontend/missions/missionContext";
import type { MissionNode } from "@/frontend/missions/nodes/missionNode";
import type { MissionNodeBase } from "@/frontend/missions/nodes/missionNodeBase";
import type { SystemEntity } from "@/frontend/systemEntity/systemEntity";

import { clamp } from "@/utils/math";
import { parseDistance } from "@/utils/strings/parseToStrings";

import {
    findAsteroidFieldEntityForBody,
    getAsteroidFieldEntityId,
    parseAsteroidFieldModel,
} from "../asteroidFieldModel";
import { asteroidFieldsI18nNamespace } from "../moduleId";
import { AsteroidFieldMissionState } from "./missionAsteroidFieldNodeSerialized";
import type { MissionAsteroidFieldNodeSerialized } from "./missionAsteroidFieldNodeSerialized";

type AsteroidFieldMissionContext = {
    readonly currentSystem: {
        readonly model: DeepReadonly<StarSystemModel>;
        getSystemEntities(): ReadonlyArray<SystemEntity>;
    };
    readonly playerPosition: Vector3;
};

/**
 * Node used to describe a trek to an asteroid field.
 */
export class MissionAsteroidFieldNode implements MissionNodeBase<MissionAsteroidFieldNodeSerialized> {
    private state: AsteroidFieldMissionState = AsteroidFieldMissionState.NOT_IN_SYSTEM;

    private readonly objectId: UniverseObjectId;

    private readonly targetSystemCoordinates: StarSystemCoordinates;

    private constructor(objectId: UniverseObjectId) {
        this.objectId = objectId;
        this.targetSystemCoordinates = objectId.systemCoordinates;
    }

    /**
     * @param objectId Identifier of the ring-bearing orbital body hosting the asteroid field.
     * @param universeBackend Universe lookup used to verify that an asteroid field entity exists for the target.
     * @returns The mission node, or null when the target is missing or has no asteroid field entity.
     */
    public static New(objectId: UniverseObjectId, universeBackend: UniverseBackend): MissionAsteroidFieldNode | null {
        const systemContentModel = universeBackend.getSystemContentModelAt(objectId.systemCoordinates);
        if (systemContentModel === null) {
            return null;
        }

        const model = universeBackend.getObjectModel(objectId);
        if (model === null || model.type !== "orbitalObject") {
            return null;
        }
        const objectModel = model.object;
        if (objectModel.type !== "telluricPlanet" && objectModel.type !== "gasPlanet") {
            return null;
        }

        if (findAsteroidFieldEntityForBody(systemContentModel.entities, objectId.idInSystem) === null) {
            return null;
        }

        return new MissionAsteroidFieldNode(objectId);
    }

    /**
     * Set the state of the asteroid field mission. Useful when deserializing an ongoing mission.
     * @param state The state of the mission
     */
    public setState(state: AsteroidFieldMissionState): void {
        this.state = state;
    }

    isCompleted(): boolean {
        return this.state === AsteroidFieldMissionState.CLOSE_ENOUGH;
    }

    equals(other: MissionNode): boolean {
        if (!(other instanceof MissionAsteroidFieldNode)) {
            return false;
        }
        return universeObjectIdEquals(this.objectId, other.objectId);
    }

    updateState(context: AsteroidFieldMissionContext): void {
        if (this.isCompleted()) {
            return;
        }

        const currentSystem = context.currentSystem;
        const currentSystemModel = currentSystem.model;

        // Skip if the current system is not the one we are looking for
        if (!starSystemCoordinatesEquals(currentSystemModel.coordinates, this.targetSystemCoordinates)) {
            this.state = AsteroidFieldMissionState.NOT_IN_SYSTEM;
            return;
        }

        const fieldEntity = currentSystem.getSystemEntities().find((entity) => {
            const model = entity.model;
            return (
                model.id === getAsteroidFieldEntityId(this.objectId.idInSystem) &&
                model.placement.type === "inFrame" &&
                model.placement.parentId === this.objectId.idInSystem
            );
        });
        if (fieldEntity === undefined) {
            return;
        }
        const fieldContent = parseAsteroidFieldModel(fieldEntity.model.content);
        if (fieldContent === null) {
            return;
        }

        const fieldTransform = fieldEntity.content.getTransform();
        fieldTransform.computeWorldMatrix(true);

        const playerPositionWorld = context.playerPosition;

        // everything will be computed in local space from here
        const playerPosition = Vector3.TransformCoordinates(
            playerPositionWorld,
            fieldTransform.getWorldMatrix().clone().invert(),
        );

        const projectionOnPlane = new Vector3(playerPosition.x, 0, playerPosition.z);
        const distanceToCenterOfBodyInPlane = projectionOnPlane.length();

        if (distanceToCenterOfBodyInPlane === 0) {
            this.state = AsteroidFieldMissionState.TOO_FAR_IN_SYSTEM;
            return;
        }

        const clampedLocalPosition = projectionOnPlane.scaleInPlace(
            clamp(distanceToCenterOfBodyInPlane, fieldContent.innerRadius, fieldContent.outerRadius) /
                distanceToCenterOfBodyInPlane,
        );

        const distance = Vector3.Distance(playerPosition, clampedLocalPosition);

        const distanceThreshold = 1000;

        if (distance < distanceThreshold) {
            this.state = AsteroidFieldMissionState.CLOSE_ENOUGH;
        } else {
            this.state = AsteroidFieldMissionState.TOO_FAR_IN_SYSTEM;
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
        if (objectModel === null || systemModel === null) {
            return "ERROR: objectModel or systemModel is null";
        }
        return t(`${asteroidFieldsI18nNamespace}:describeAsteroidFieldTrek`, {
            objectName: objectModel.object.name,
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
            return t(`${asteroidFieldsI18nNamespace}:missionCompleted`);
        }

        const targetObject = universeBackend.getObjectModel(this.objectId);
        if (targetObject === null) {
            return "ERROR: targetObject is null";
        }

        switch (this.state) {
            case AsteroidFieldMissionState.NOT_IN_SYSTEM:
                return getGoToSystemInstructions(
                    context,
                    this.targetSystemCoordinates,
                    keyboardLayout,
                    universeBackend,
                    t,
                );
            case AsteroidFieldMissionState.TOO_FAR_IN_SYSTEM:
                return t("missions:common:getCloserToTarget", {
                    objectName: targetObject.object.name,
                });
            case AsteroidFieldMissionState.CLOSE_ENOUGH:
                return t(`${asteroidFieldsI18nNamespace}:missionCompleted`);
            default:
                return assertUnreachable(this.state);
        }
    }

    getTargetSystems(): Array<StarSystemCoordinates> {
        return [this.targetSystemCoordinates];
    }

    getGuidanceTargetObjectIds(): Array<UniverseObjectId> {
        return [];
    }

    serialize(): MissionAsteroidFieldNodeSerialized {
        return {
            type: "asteroid_field",
            objectId: this.objectId,
            state: this.state,
        };
    }
}
