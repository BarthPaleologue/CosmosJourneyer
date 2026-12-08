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

import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { meters } from "@cosmos-journeyer/physics";
import type { Meters } from "@cosmos-journeyer/physics";
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";

import { LandingPadProvider, LandingPadSize } from "./landingPadProvider";
import type { ILandingPad, LandingRequest } from "./landingPadProvider";

// Mock LandingPad implementation for testing
class MockLandingPad implements ILandingPad {
    getIdentifier(): string {
        return "0";
    }
    private readonly padSize: LandingPadSize;
    private readonly padNumber: number;

    private static PAD_NUMBER = 0;

    private readonly transform: TransformNode;

    constructor(padSize: LandingPadSize, scene: Scene) {
        this.transform = new TransformNode("landing pad", scene);
        this.padSize = padSize;
        this.padNumber = MockLandingPad.PAD_NUMBER++;
    }

    getPadNumber(): number {
        return this.padNumber;
    }

    getPadSize(): LandingPadSize {
        return this.padSize;
    }

    getPadHeight(): Meters {
        return meters(0);
    }

    // Implement other required LandingPad methods with minimal functionality
    getTransform(): TransformNode {
        return this.transform;
    }
    dispose(): void {
        this.transform.dispose();
    }
    getBoundingRadius(): Meters {
        return meters(0);
    }
}

describe("LandingPadProvider", () => {
    let smallPad: ILandingPad;
    let mediumPad: ILandingPad;
    let largePad: ILandingPad;
    let allPads: Array<ILandingPad>;
    let landingPadProvider: LandingPadProvider;

    beforeEach(() => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        onTestFinished(() => {
            scene.dispose();
            engine.dispose();
        });
        smallPad = new MockLandingPad(LandingPadSize.SMALL, scene);
        mediumPad = new MockLandingPad(LandingPadSize.MEDIUM, scene);
        largePad = new MockLandingPad(LandingPadSize.LARGE, scene);
        allPads = [smallPad, mediumPad, largePad];

        // Pass the array directly instead of a lambda
        landingPadProvider = new LandingPadProvider(allPads);
    });

    it("should return all landing pads", () => {
        expect(landingPadProvider.getLandingPads()).toEqual(allPads);
        expect(landingPadProvider.getLandingPads().length).toBe(3);
    });

    it("should initially return all landing pads as available", () => {
        expect(landingPadProvider.getAvailableLandingPads()).toEqual(allPads);
        expect(landingPadProvider.getAvailableLandingPads().length).toBe(3);
    });

    it("should handle landing request for small pad", () => {
        const request: LandingRequest = { minimumPadSize: LandingPadSize.SMALL };
        const assignedPad = landingPadProvider.handleLandingRequest(request);

        // Should get smallest suitable pad (in this case, small)
        expect(assignedPad).toBe(smallPad);

        // The small pad should now be unavailable
        expect(landingPadProvider.getAvailableLandingPads().length).toBe(2);
        expect(landingPadProvider.getAvailableLandingPads()).not.toContain(smallPad);
    });

    it("should handle landing request for medium pad", () => {
        const request: LandingRequest = { minimumPadSize: LandingPadSize.MEDIUM };
        const assignedPad = landingPadProvider.handleLandingRequest(request);

        // Should get smallest suitable pad (in this case, medium)
        expect(assignedPad).toBe(mediumPad);

        // The medium pad should now be unavailable
        expect(landingPadProvider.getAvailableLandingPads().length).toBe(2);
        expect(landingPadProvider.getAvailableLandingPads()).not.toContain(mediumPad);
    });

    it("should handle landing request for large pad", () => {
        const request: LandingRequest = { minimumPadSize: LandingPadSize.LARGE };
        const assignedPad = landingPadProvider.handleLandingRequest(request);

        // Should get smallest suitable pad (in this case, large)
        expect(assignedPad).toBe(largePad);

        // The large pad should now be unavailable
        expect(landingPadProvider.getAvailableLandingPads().length).toBe(2);
        expect(landingPadProvider.getAvailableLandingPads()).not.toContain(largePad);
    });

    it("should return null when no suitable landing pad is available", () => {
        // Allocate all pads
        landingPadProvider.handleLandingRequest({ minimumPadSize: LandingPadSize.SMALL });
        landingPadProvider.handleLandingRequest({ minimumPadSize: LandingPadSize.MEDIUM });
        landingPadProvider.handleLandingRequest({ minimumPadSize: LandingPadSize.LARGE });

        // Try to allocate another pad
        const assignedPad = landingPadProvider.handleLandingRequest({ minimumPadSize: LandingPadSize.SMALL });

        expect(assignedPad).toBeNull();
    });

    it("should cancel landing request and make pad available again", () => {
        // Allocate a pad
        const request: LandingRequest = { minimumPadSize: LandingPadSize.MEDIUM };
        const assignedPad = landingPadProvider.handleLandingRequest(request);
        if (assignedPad === null) {
            throw new Error("Assigned pad is null");
        }

        expect(landingPadProvider.getAvailableLandingPads().length).toBe(2);

        // Cancel the request
        landingPadProvider.cancelLandingRequest(assignedPad);

        // The pad should be available again
        expect(landingPadProvider.getAvailableLandingPads().length).toBe(3);
        expect(landingPadProvider.getAvailableLandingPads()).toContain(assignedPad);
    });

    it("should prioritize smallest suitable pad", () => {
        // Request a pad that's at least medium
        const request: LandingRequest = { minimumPadSize: LandingPadSize.MEDIUM };

        // Should get medium pad, not large
        const assignedPad = landingPadProvider.handleLandingRequest(request);
        expect(assignedPad).toBe(mediumPad);
        if (assignedPad !== mediumPad) {
            throw new Error("Assigned pad is not the expected medium pad");
        }

        // Make medium unavailable
        landingPadProvider.cancelLandingRequest(assignedPad);

        // Now make both small and medium unavailable
        landingPadProvider.handleLandingRequest({ minimumPadSize: LandingPadSize.SMALL });
        landingPadProvider.handleLandingRequest({ minimumPadSize: LandingPadSize.MEDIUM });

        // Now if we request medium again, we should get large since it's the only suitable one left
        const newAssignedPad = landingPadProvider.handleLandingRequest({ minimumPadSize: LandingPadSize.MEDIUM });
        expect(newAssignedPad).toBe(largePad);
    });
});
