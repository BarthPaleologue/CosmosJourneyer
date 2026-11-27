import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { getOrbitalPeriod, radians, seconds } from "@cosmos-journeyer/physics";
import { describe, expect, it } from "vitest";

import { computeAbsoluteOrientation, computeSpinAxisOrientation, getPointOnOrbitLocal } from "@/frontend/helpers/orbit";

import { getVestaModel } from "../../vesta/vesta";
import { generateSpaceElevatorModel } from "./spaceElevatorModelGenerator";

describe("space elevator synchronous attitude", () => {
    it.each([0, 0.6, -0.8])("keeps the tether radial over the equator at inclination %s", (inclination) => {
        const { starSystem } = getVestaModel();
        const planet = starSystem.planets.find((body) => body.type === "telluricPlanet");
        if (planet === undefined) {
            throw new Error("Expected a telluric planet");
        }
        planet.orbit.plane.inclination = radians(inclination);
        planet.orbit.plane.longitudeOfAscendingNode = radians(0);
        planet.spin.axialTilt = radians(0.3);
        planet.spin.axisAzimuth = radians(0);
        const parentSpinAxis = Vector3.Up().applyRotationQuaternion(
            computeSpinAxisOrientation(planet.orbit.plane, planet.spin),
        );
        const model = generateSpaceElevatorModel("elevator", 42, planet, starSystem);
        const { orbit, attitude } = model.placement;
        const period = getOrbitalPeriod(orbit.semiMajorAxis, planet.mass);
        const local = attitude.localFrameOrientation;
        const modelOrientation = Quaternion.RotationYawPitchRoll(local.yaw, local.pitch, local.roll);
        for (const phase of [-1, 0, 0.125, 0.25, 0.5, 0.75, 1, 10]) {
            const time = phase * period;
            const position = getPointOnOrbitLocal(orbit, planet.mass, seconds(time));
            const orientation = computeAbsoluteOrientation(orbit.plane, attitude.spin, seconds(time)).multiply(
                modelOrientation,
            );
            const tetherUp = Vector3.Up().applyRotationQuaternion(orientation);
            const radialDirection = position.normalize();
            expect(Vector3.Dot(tetherUp, radialDirection)).toBeCloseTo(1, 6);
            expect(Vector3.Dot(parentSpinAxis, radialDirection)).toBeCloseTo(0, 6);
        }
    });
});
