//  This file is part of Cosmos Journeyer
//
//  Copyright (C) 2026 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>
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

import type { Material } from "@babylonjs/core/Materials/material";
import { PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import {
    Axis,
    Color3,
    CreateCylinder,
    CreateIcoSphere,
    CreateSphere,
    CSG2,
    Matrix,
    PBRMaterial,
    PBRMetallicRoughnessMaterial,
    PointLight,
    Quaternion,
    Vector3,
} from "@babylonjs/core/pure";
import type { Mesh, Scene } from "@babylonjs/core/pure";
import { seconds, watts } from "@cosmos-journeyer/physics";
import type { Meters, Seconds } from "@cosmos-journeyer/physics";
import { assertUnreachable } from "@cosmos-journeyer/typescript";
import type { DeepReadonly } from "@cosmos-journeyer/typescript";

import { createRing } from "@/frontend/assets/procedural/helpers/ringBuilder";
import { getBoundingRadius } from "@/frontend/helpers/boundingRadius";
import type { ClusteredLightingRegion } from "@/frontend/helpers/clusteredLightingSystem";
import { createEnvironmentAggregate } from "@/frontend/helpers/havok";
import type { SystemContent } from "@/frontend/systemEntity/systemEntity";
import { createFlatSpectrum, RadioBand } from "@/frontend/targeting/spectrum";
import type { ElectromagneticSpectrum } from "@/frontend/targeting/spectrum";
import { LandingPad } from "@/frontend/universe/orbitalFacility/landingPad";
import { LandingPadProvider, LandingPadSize } from "@/frontend/universe/orbitalFacility/landingPadProvider";

import { lerpSmooth } from "@/utils/math";

import type { UplinkModel } from "./uplinkModel";

export const UplinkState = {
    IDLE: "idle",
    SCANNING: "scanning",
} as const;
export type UplinkState = (typeof UplinkState)[keyof typeof UplinkState];

const OuterRadius = 1e3;
const ShellThickness = 50;
const EntranceInnerRadius = 120;
const EntranceWallThickness = 50;
const EntranceExteriorLength = 25;
const EntranceInteriorLength = 25;
const EntranceLength = ShellThickness + EntranceExteriorLength + EntranceInteriorLength;
const EntranceCenter = OuterRadius + (EntranceExteriorLength - ShellThickness - EntranceInteriorLength) / 2;
const EntranceInteriorEndZ = EntranceCenter - EntranceLength / 2;
const LandingPadInset = 150;
const OrbRadius = 2.5;
const ShellSubdivisions = 5;
const SurfaceOrbClearance = 1;
const EntranceTessellation = 6;
const MaxSurfaceOrbs = 48;
const MaxSurfaceLights = 12;

const RingCount = 4;
const MinRingRadius = 250;
const MaxRingRadius = 650;
const RingWidth = 5;
const RingHeight = 40;

const PhysicsActivationRangeFactor = 100;
const PhysicsDeactivationRangeFactor = 120;

const CentralLightIntensity = 5e6;
const SurfaceLightIntensity = 150;

const UplinkRadioEmissionPower = watts(4 * Math.PI * 1000e3 ** 2 * 1e-17);

export class Uplink implements SystemContent, ClusteredLightingRegion {
    readonly spectrum: ElectromagneticSpectrum = createFlatSpectrum(UplinkRadioEmissionPower, RadioBand);

    private readonly scene: Scene;
    private readonly shell: Mesh;
    private readonly shellMaterial: PBRMetallicRoughnessMaterial;
    private readonly centralOrb: Mesh;
    private readonly centralOrbMaterial: PBRMaterial;
    private readonly ringMaterial: PBRMaterial;
    private readonly rings: Array<Readonly<{ mesh: Mesh; rotationAxis: Vector3; rotationPeriod: number }>> = [];
    private readonly lights: Array<PointLight> = [];
    private readonly landingPad: LandingPad;
    private readonly landingPadProvider: LandingPadProvider;
    private readonly boundingRadius: Meters;
    private readonly tempRingRotation = Quaternion.Identity();

    private readonly physicsAggregates: Array<PhysicsAggregate> = [];
    private physicsEnabled = false;

    private state: UplinkState = UplinkState.SCANNING;
    private ringRotationMask = 0;

    constructor(model: DeepReadonly<UplinkModel>, landingPadMaterial: Material, scene: Scene) {
        this.scene = scene;

        const outerSphere = CreateIcoSphere(
            `${model.type}OuterSphereSource`,
            { radius: OuterRadius, subdivisions: ShellSubdivisions, flat: false },
            scene,
        );
        const innerSphere = CreateIcoSphere(
            `${model.type}InnerSphereSource`,
            { radius: OuterRadius - ShellThickness, subdivisions: ShellSubdivisions, flat: false },
            scene,
        );
        const entranceOuter = CreateCylinder(
            `${model.type}EntranceOuterSource`,
            {
                height: EntranceLength,
                diameter: 2 * (EntranceInnerRadius + EntranceWallThickness),
                tessellation: EntranceTessellation,
            },
            scene,
        );
        const entranceInner = CreateCylinder(
            `${model.type}EntranceInnerSource`,
            {
                height: EntranceLength + 2 * EntranceWallThickness,
                diameter: 2 * EntranceInnerRadius,
                tessellation: EntranceTessellation,
            },
            scene,
        );

        for (const entrancePart of [entranceOuter, entranceInner]) {
            entrancePart.rotation.x = Math.PI / 2;
            entrancePart.position.z = EntranceCenter;
        }

        const sourceMeshes = [outerSphere, innerSphere, entranceOuter, entranceInner];
        const csgs: Array<CSG2> = [];
        const outerSphereCsg = CSG2.FromMesh(outerSphere);
        const innerSphereCsg = CSG2.FromMesh(innerSphere);
        const entranceOuterCsg = CSG2.FromMesh(entranceOuter);
        const entranceInnerCsg = CSG2.FromMesh(entranceInner);
        csgs.push(outerSphereCsg, innerSphereCsg, entranceOuterCsg, entranceInnerCsg);

        const shellCsg = outerSphereCsg.subtract(innerSphereCsg);
        const piercedShellCsg = shellCsg.subtract(entranceInnerCsg);
        const entranceCsg = entranceOuterCsg.subtract(entranceInnerCsg);
        const resultCsg = piercedShellCsg.add(entranceCsg);
        csgs.push(shellCsg, piercedShellCsg, entranceCsg, resultCsg);

        this.shellMaterial = new PBRMetallicRoughnessMaterial("uplinkShellMaterial", scene);
        this.shellMaterial.baseColor = Color3.FromHexString("#686868");
        this.shellMaterial.roughness = 0.3;
        this.shellMaterial.metallic = 0;

        this.shell = resultCsg.toMesh(model.type, scene, { materialToUse: this.shellMaterial });
        this.shell.convertToFlatShadedMesh();

        const surfaceOrbPositions = this.getSurfaceOrbPositions();
        this.ringMaterial = new PBRMaterial("uplinkRingMaterial", scene);
        this.ringMaterial.albedoColor = Color3.Black();
        this.ringMaterial.roughness = 0.2;
        this.ringMaterial.metallic = 0;
        this.initRings(scene);

        this.centralOrb = CreateSphere("centralOrb", { diameter: 2 * OrbRadius }, scene);
        this.centralOrb.parent = this.shell;
        this.centralOrbMaterial = new PBRMaterial("orbMat", scene);
        this.centralOrbMaterial.emissiveColor.setAll(1);
        this.centralOrb.material = this.centralOrbMaterial;

        const orbInstanceBuffer = new Float32Array((surfaceOrbPositions.length + 1) * 16);
        orbInstanceBuffer.set(Matrix.IdentityReadOnly.asArray(), 0);
        for (const [orbIndex, position] of surfaceOrbPositions.entries()) {
            orbInstanceBuffer.set(
                Matrix.Translation(position.x, position.y, position.z).asArray(),
                (orbIndex + 1) * 16,
            );
        }
        this.centralOrb.thinInstanceSetBuffer("matrix", orbInstanceBuffer, 16, true);

        const centralLight = new PointLight(`${model.type}CentralLight`, Vector3.Zero(), scene, true);
        centralLight.range = 2 * OuterRadius;
        centralLight.intensity = CentralLightIntensity;
        centralLight.diffuse = Color3.White();
        centralLight.parent = this.shell;
        this.lights.push(centralLight);

        const surfaceLightStride = Math.max(1, Math.ceil(surfaceOrbPositions.length / MaxSurfaceLights));
        for (let orbIndex = 0; orbIndex < surfaceOrbPositions.length; orbIndex += surfaceLightStride) {
            const position = surfaceOrbPositions[orbIndex];
            if (position === undefined) {
                continue;
            }
            const light = new PointLight(`${model.type}SurfaceLight${orbIndex}`, position, scene, true);
            light.range = 150;
            light.intensity = SurfaceLightIntensity;
            light.diffuse = Color3.White();
            light.parent = this.shell;
            this.lights.push(light);
        }

        this.landingPad = new LandingPad("1", LandingPadSize.SMALL, landingPadMaterial, scene);
        const padTransform = this.landingPad.getTransform();
        const padBounds = padTransform.getHierarchyBoundingVectors();
        const padHalfWidth = (padBounds.max.x - padBounds.min.x) / 2;
        const padDepth = padBounds.max.z - padBounds.min.z;
        const padTopY = -Math.sqrt(EntranceInnerRadius ** 2 - padHalfWidth ** 2);
        padTransform.parent = this.shell;
        padTransform.position.set(
            0,
            padTopY - this.landingPad.getPadHeight() / 2,
            EntranceInteriorEndZ - LandingPadInset - padDepth / 2,
        );
        this.landingPadProvider = new LandingPadProvider([this.landingPad]);
        this.landingPad.disablePhysics();

        for (const sourceMesh of sourceMeshes) {
            sourceMesh.dispose();
        }
        for (const csg of csgs) {
            csg.dispose();
        }

        this.boundingRadius = getBoundingRadius(this.shell);
    }

    private getSurfaceOrbPositions(): Array<Vector3> {
        this.shell.updateFacetData();
        const facetPositions = this.shell.getFacetLocalPositions();
        const facetNormals = this.shell.getFacetLocalNormals();
        const candidates = facetPositions.flatMap((facetPosition, facetIndex) => {
            const facetNormal = facetNormals[facetIndex];
            if (facetNormal === undefined || Vector3.Dot(facetNormal, Vector3.Normalize(facetPosition)) > -0.9) {
                return [];
            }
            return [facetPosition.add(facetNormal.scale(OrbRadius + SurfaceOrbClearance))];
        });
        this.shell.disableFacetData();

        if (candidates.length <= MaxSurfaceOrbs) {
            return candidates;
        }

        const stride = Math.ceil(candidates.length / MaxSurfaceOrbs);
        const sampled: Array<Vector3> = [];
        for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += stride) {
            const candidate = candidates[candidateIndex];
            if (candidate !== undefined) {
                sampled.push(candidate);
            }
        }
        return sampled.slice(0, MaxSurfaceOrbs);
    }

    private initRings(scene: Scene): void {
        for (let ringIndex = 0; ringIndex < RingCount; ringIndex++) {
            const ringRadius = MinRingRadius + (ringIndex * (MaxRingRadius - MinRingRadius)) / (RingCount - 1);
            const ring = createRing(ringRadius, RingWidth, RingHeight, 64, scene);
            ring.name = `Ring${ringIndex}`;
            const phase = ringIndex * 2.399963229728653;
            ring.rotationQuaternion ??= Quaternion.Identity();
            Quaternion.FromEulerAnglesToRef(phase, phase * 1.7, phase * 2.3, ring.rotationQuaternion);
            ring.material = this.ringMaterial;
            ring.parent = this.shell;

            const ringNormal = Axis.Y.rotateByQuaternionToRef(ring.rotationQuaternion, Vector3.Zero());
            const rotationAxis = Vector3.Cross(ringNormal, Axis.Y);
            if (rotationAxis.lengthSquared() < 1e-6) {
                rotationAxis.copyFrom(Axis.X);
            } else {
                rotationAxis.normalize();
            }

            this.rings.push({ mesh: ring, rotationAxis, rotationPeriod: 0.1 * ringRadius });
        }
    }

    getTransform(): Mesh {
        return this.shell;
    }

    getBoundingRadius(): Meters {
        return this.boundingRadius;
    }

    getLights(): ReadonlyArray<PointLight> {
        return this.lights;
    }

    getLandingPadProvider(): LandingPadProvider {
        return this.landingPadProvider;
    }

    setState(state: UplinkState): void {
        this.state = state;
    }

    update(observerPosition: Vector3, deltaSeconds: Seconds): void {
        this.updatePhysics(observerPosition);

        const velocityHalfLife = seconds(1);
        switch (this.state) {
            case "idle":
                this.ringRotationMask = lerpSmooth(this.ringRotationMask, 0, velocityHalfLife, deltaSeconds);
                break;
            case "scanning":
                this.ringRotationMask = lerpSmooth(this.ringRotationMask, 1, velocityHalfLife, deltaSeconds);
                break;
            default:
                assertUnreachable(this.state);
        }

        this.updateRingRotation(deltaSeconds);
    }

    private updatePhysics(observerPosition: Vector3): void {
        this.shell.computeWorldMatrix(true);
        const distance = Vector3.Distance(observerPosition, this.shell.getAbsolutePosition());
        if (!this.physicsEnabled && distance < PhysicsActivationRangeFactor * this.boundingRadius) {
            this.enablePhysics();
        } else if (this.physicsEnabled && distance > PhysicsDeactivationRangeFactor * this.boundingRadius) {
            this.disablePhysics();
        }
    }

    private enablePhysics(): void {
        if (this.physicsEnabled) {
            return;
        }

        this.physicsAggregates.push(
            createEnvironmentAggregate(this.shell, PhysicsShapeType.MESH, this.scene),
            ...this.rings.map(({ mesh }) => createEnvironmentAggregate(mesh, PhysicsShapeType.MESH, this.scene)),
        );
        this.landingPad.enablePhysics(this.scene);
        this.physicsEnabled = true;
    }

    private disablePhysics(): void {
        if (!this.physicsEnabled) {
            return;
        }

        for (const aggregate of this.physicsAggregates) {
            aggregate.dispose();
        }
        this.physicsAggregates.length = 0;
        this.landingPad.disablePhysics();
        this.physicsEnabled = false;
    }

    private updateRingRotation(deltaSeconds: Seconds): void {
        if (this.ringRotationMask === 0) {
            return;
        }

        for (const { mesh, rotationAxis, rotationPeriod } of this.rings) {
            const rotationQuaternion = mesh.rotationQuaternion;
            if (rotationQuaternion === null) {
                continue;
            }

            const deltaRotation = Quaternion.RotationAxisToRef(
                rotationAxis,
                (2 * Math.PI * deltaSeconds * this.ringRotationMask) / rotationPeriod,
                this.tempRingRotation,
            );

            deltaRotation.multiplyToRef(rotationQuaternion, rotationQuaternion);
        }
    }

    dispose(): void {
        this.disablePhysics();

        for (const light of this.lights) {
            light.dispose();
        }
        this.lights.length = 0;

        this.landingPad.dispose();

        for (const { mesh } of this.rings) {
            mesh.dispose();
        }
        this.rings.length = 0;

        this.centralOrb.dispose();
        this.shell.dispose();
        this.shellMaterial.dispose();
        this.centralOrbMaterial.dispose();
        this.ringMaterial.dispose();
    }
}
