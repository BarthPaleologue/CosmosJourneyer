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
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { meters } from "@cosmos-journeyer/physics";
import type { Meters, MetersPerSecond } from "@cosmos-journeyer/physics";
import { assertUnreachable } from "@cosmos-journeyer/typescript";

import type { SpaceObject } from "@/frontend/universe/systemObject";

import { isInsideRingRadialBounds, isPositionInsideRingVolume, projectPositionOnRingPlane } from "@/utils/ringVolume";

import type { RingWarpInfluence, SolidWarpInfluence, WarpInfluence } from "./warpInfluence";

const NB_SECONDS_PREDICTION = 0.3;

export type WarpPath = {
    readonly shipPosition: Vector3;
    readonly shipForward: Vector3;
    readonly predictedPosition: Vector3;
    readonly predictedTraveledDistance: Meters;
};

/**
 * Predicts the ship position over the warp clearance horizon.
 * @param shipTransform Ship position and forward direction.
 * @param currentVelocity Current forward speed used to predict clearance.
 * @returns The path shared by object and influence clearance checks.
 */
export function predictWarpPath(shipTransform: TransformNode, currentVelocity: MetersPerSecond): WarpPath {
    const shipPosition = shipTransform.getAbsolutePosition();
    const shipForward = shipTransform.forward;
    const predictedTraveledDistance = meters(currentVelocity * NB_SECONDS_PREDICTION);
    const predictedPosition = shipPosition.add(shipForward.scale(predictedTraveledDistance));
    return { shipPosition, shipForward, predictedPosition, predictedTraveledDistance };
}

/**
 * Checks whether the predicted path clears a nearby solid object.
 * @param path Predicted ship path.
 * @param altitude Measured clearance for this object, in meters, or null when unavailable.
 * @param nearestObject Nearest spatial object.
 * @returns Whether the predicted path clears the body.
 */
export function canClearNearestObject(path: WarpPath, altitude: Meters | null, nearestObject: SpaceObject): boolean {
    const object = nearestObject.object;
    const nearestObjectPosition = object.getTransform().getAbsolutePosition();

    const distanceToObjectCenter = Vector3.Distance(path.shipPosition, nearestObjectPosition);
    const roughDistance = meters(distanceToObjectCenter - object.getBoundingRadius());
    const distanceToObject = altitude !== null ? meters(Math.min(altitude, roughDistance)) : roughDistance;

    const emergencyMargin = meters(0.03 * object.getBoundingRadius());
    if (distanceToObject <= emergencyMargin) {
        return false;
    }

    const directionToObject = nearestObjectPosition.subtract(path.shipPosition).normalize();
    const predictedDistanceToObject = meters(distanceToObject - path.predictedTraveledDistance);
    const willBeTooClose = predictedDistanceToObject < emergencyMargin;
    const isGettingCloser = path.shipForward.dot(directionToObject) > 0;
    return !(willBeTooClose && isGettingCloser);
}

/**
 * Checks whether the predicted path clears all solid and ring-shaped warp influences.
 * @param path Predicted ship path.
 * @param warpInfluences Volumes contributed by nearby system entities.
 * @returns Whether the predicted path avoids all contributed volumes.
 */
export function canEngageWarpDriveThroughInfluences(
    path: WarpPath,
    warpInfluences: ReadonlyArray<WarpInfluence>,
): boolean {
    for (const influence of warpInfluences) {
        switch (influence.type) {
            case "ring":
                if (willPathCrossRing(path, influence)) {
                    return false;
                }
                break;
            case "solid":
                if (!canClearSolidInfluence(path, influence)) {
                    return false;
                }
                break;
            default:
                return assertUnreachable(influence);
        }
    }
    return true;
}

/**
 * @param path Predicted ship path.
 * @param influence Ring geometry tested against the path segment.
 * @returns Whether the ship is inside or crossing the ring volume.
 */
function willPathCrossRing(path: WarpPath, influence: RingWarpInfluence): boolean {
    const ringVolume = influence.volume;
    const ringProjection = projectPositionOnRingPlane(path.shipPosition, ringVolume);
    const nextRingProjection = projectPositionOnRingPlane(path.predictedPosition, ringVolume);
    const isAboveRing = isInsideRingRadialBounds(ringProjection.planarDistance, ringVolume);
    const willBeAboveRing = isInsideRingRadialBounds(nextRingProjection.planarDistance, ringVolume);
    const isInRing = isPositionInsideRingVolume(path.shipPosition, ringVolume);
    const willCrossRing =
        Math.sign(ringProjection.signedHeight) !== Math.sign(nextRingProjection.signedHeight) &&
        (willBeAboveRing || isAboveRing);

    return isInRing || willCrossRing;
}

/**
 * @param path Predicted ship path.
 * @param influence Solid volume tested against the path.
 * @returns Whether the predicted path clears the solid volume.
 */
function canClearSolidInfluence(path: WarpPath, influence: SolidWarpInfluence): boolean {
    const { center, radius } = influence.volume;
    const emergencyMargin = meters(0.03 * radius);
    const currentClearance = meters(Vector3.Distance(path.shipPosition, center) - radius);
    if (currentClearance <= emergencyMargin) {
        return false;
    }

    const directionToCenter = center.subtract(path.shipPosition).normalize();
    const predictedClearance = meters(currentClearance - path.predictedTraveledDistance);
    const willBeTooClose = predictedClearance < emergencyMargin;
    const isGettingCloser = path.shipForward.dot(directionToCenter) > 0;
    return !(willBeTooClose && isGettingCloser);
}
