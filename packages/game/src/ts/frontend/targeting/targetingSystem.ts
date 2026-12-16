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
import { Observable } from "@babylonjs/core/Misc/observable";
import { meters } from "@cosmos-journeyer/physics";
import type { Meters } from "@cosmos-journeyer/physics";

import type { Transformable } from "../universe/architecture/transformable";
import type { Sensor } from "./sensors/sensor";
import type { Target } from "./target";
import { TargetAcquisition } from "./targetContact";
import type { TargetContact } from "./targetContact";
import type { TargetCursorPresentationFactory } from "./targetCursor";

export class TargetingSystem {
    readonly onTargetsAddedObservable = new Observable<Iterable<Target>>();
    readonly onTargetsRemovedObservable = new Observable<Iterable<Target>>();

    private readonly targets = new Map<TransformNode, TargetContact>();
    private readonly sensors: ReadonlyArray<Sensor>;
    private target: Target | null = null;
    private readonly knownTargets = new Set<TransformNode>();
    private readonly observerPosition = Vector3.Zero();

    constructor(sensors: ReadonlyArray<Sensor>) {
        this.sensors = sensors;
    }

    public *getTargets(): Iterable<Target> {
        for (const contact of this.targets.values()) {
            yield contact.target;
        }
    }

    public addContacts(contacts: Iterable<TargetContact>): void {
        const added: Array<Target> = [];
        for (const contact of contacts) {
            const object = contact.target;
            const transform = object.getTransform();
            if (!this.targets.has(transform)) {
                this.targets.set(transform, contact);
                added.push(object);
            }
        }
        if (added.length > 0) {
            this.onTargetsAddedObservable.notifyObservers(added);
        }
    }

    public removeTarget(object: Transformable): void {
        const target = this.targets.get(object.getTransform())?.target;
        if (target === undefined) {
            return;
        }
        this.targets.delete(object.getTransform());
        this.knownTargets.delete(object.getTransform());
        if (this.target === target) {
            this.target = null;
        }
        this.onTargetsRemovedObservable.notifyObservers([target]);
    }

    /**
     * Updates the position used to evaluate sensor range.
     * @param observerPosition Observer's world-space position.
     */
    public update(observerPosition: Vector3): void {
        this.observerPosition.copyFrom(observerPosition);
    }

    public reset(): void {
        const removed = [...this.getTargets()];
        this.targets.clear();
        this.target = null;
        this.knownTargets.clear();
        this.observerPosition.setAll(0);
        if (removed.length > 0) {
            this.onTargetsRemovedObservable.notifyObservers(removed);
        }
    }

    /**
     * Selects or clears a target; forced selection can bypass sensor availability.
     * @param object Object to select, or `null` to clear the current selection.
     * @param options Optional settings, such as an explicit selection state; true selects and false clears.
     */
    public setTarget(object: Transformable | null, options?: Partial<{ forcedValue: boolean }>): void {
        const target = object === null ? null : (this.getContact(object)?.target ?? null);
        let shouldHide = this.target === target;
        const forcedValue = options?.forcedValue;
        if (forcedValue !== undefined) {
            shouldHide = !forcedValue;
        }
        this.target = shouldHide ? null : target;
    }

    public getTarget(): Target | null {
        return this.target;
    }

    private getContact(object: Transformable): TargetContact | null {
        return this.targets.get(object.getTransform()) ?? null;
    }

    /**
     * Returns the module-provided cursor presentation factory attached to a registered target.
     * @param object Target whose contribution is queried.
     * @returns The presentation factory, or undefined when the core presentation applies.
     */
    public getCursorPresentationFactory(object: Transformable): TargetCursorPresentationFactory | undefined {
        return this.getContact(object)?.createCursorPresentation;
    }

    public setKnownTargets(objects: Iterable<Target>): void {
        this.knownTargets.clear();
        for (const object of objects) {
            if (this.targets.has(object.getTransform())) {
                this.knownTargets.add(object.getTransform());
            }
        }
    }

    public hasKnownOverride(object: Target): boolean {
        return this.knownTargets.has(object.getTransform());
    }

    public isKnown(object: Target): boolean {
        const contact = this.getContact(object);
        return contact !== null && (contact.acquisition === TargetAcquisition.KNOWN || this.hasKnownOverride(object));
    }

    /**
     * Returns the farthest detection distance across all active sensors.
     * @param target Target whose signature is evaluated.
     * @returns Detection range in meters, or zero when no sensor can detect the target.
     */
    public getDetectionRange(target: Target): Meters {
        let range = 0;
        for (const sensor of this.sensors) {
            range = Math.max(range, sensor.getDetectionRange(target));
        }
        return meters(range);
    }

    /**
     * Checks whether a registered target is known, selected, or within sensor range.
     * @param object Target whose availability is checked.
     * @returns Whether the target can currently be presented as available.
     */
    public isAvailable(object: Target): boolean {
        const contact = this.getContact(object);
        if (contact === null) {
            return false;
        }
        if (this.isKnown(object) || contact.target === this.target) {
            return true;
        }
        const transform = contact.target.getTransform();
        transform.computeWorldMatrix(true);
        const range = this.getDetectionRange(contact.target);
        return Vector3.DistanceSquared(transform.getAbsolutePosition(), this.observerPosition) <= range * range;
    }
}
