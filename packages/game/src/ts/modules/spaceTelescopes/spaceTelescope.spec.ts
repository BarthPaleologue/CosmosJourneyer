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

import "@babylonjs/core/Physics/physicsEngineComponent";

import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { GetEnvironmentBRDFTexture } from "@babylonjs/core/Misc/brdfTextureTools";
import { PhysicsMotionType, PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { FoilMaterial } from "@/frontend/assets/materials/foil";
import { createHavokForTests } from "@/frontend/helpers/havokTest";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";

import { getPhysicsEngineV2 } from "@/utils/physicsEngineV2";

import { CollisionMask } from "@/settings";

import { createPrimaryMirrorSegments } from "./primaryMirror";
import { SpaceTelescope } from "./spaceTelescope";
import { createSpaceTelescopeModel } from "./spaceTelescopeModel";

describe("SpaceTelescope", () => {
    let engine: NullEngine;
    let scene: Scene;
    let foil: FoilMaterial;
    const model = createSpaceTelescopeModel();

    beforeEach(() => {
        engine = new NullEngine();
        scene = new Scene(engine);
        scene.useRightHandedSystem = true;
        const texture = new Texture(null, scene);
        foil = new FoilMaterial({ albedo: texture, normal: texture, roughness: texture }, scene);
    });

    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    it("renders a Y-up mirror with every segment inside its bounds", () => {
        const telescope = new SpaceTelescope(model, foil, scene);
        const mirror = scene.getMeshByName("primaryMirror");
        if (!(mirror instanceof Mesh)) {
            throw new Error("Expected the instanced primary mirror");
        }

        const segments = createPrimaryMirrorSegments(model.primaryMirror);
        mirror.computeWorldMatrix(true);
        expect(mirror.up.equalsWithEpsilon(Vector3.UpReadOnly)).toBe(true);
        expect(mirror.thinInstanceCount).toBe(segments.length);
        for (const { position } of segments) {
            expect(mirror.getBoundingInfo().boundingBox.intersectsPoint(position)).toBe(true);
        }
        for (const mesh of telescope.getTransform().getChildMeshes()) {
            expect(mesh.receiveShadows).toBe(true);
            mesh.computeWorldMatrix(true);
            for (const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld) {
                expect(corner.length()).toBeLessThanOrEqual(telescope.radius + 1e-5);
            }
        }
        telescope.dispose();
    });

    it("releases its meshes and materials and preserves borrowed resources", () => {
        const sharedBRDF = GetEnvironmentBRDFTexture(scene);
        const baseline = {
            meshes: scene.meshes.length,
            geometries: scene.geometries.length,
            materials: scene.materials.length,
            textures: scene.textures.length,
            transformNodes: scene.transformNodes.length,
        };

        for (let load = 0; load < 2; load++) {
            const telescope = new SpaceTelescope(model, foil, scene);
            const ownedMaterials = scene.materials.slice(baseline.materials);
            const onMaterialDisposed = vi.fn();
            for (const material of ownedMaterials) {
                material.onDisposeObservable.add(onMaterialDisposed);
            }
            telescope.dispose();

            expect(ownedMaterials.length).toBeGreaterThan(0);
            expect(onMaterialDisposed).toHaveBeenCalledTimes(ownedMaterials.length);
            expect(scene.meshes).toHaveLength(baseline.meshes);
            expect(scene.geometries).toHaveLength(baseline.geometries);
            expect(scene.materials).toHaveLength(baseline.materials);
            expect(scene.textures).toHaveLength(baseline.textures);
            expect(scene.transformNodes).toHaveLength(baseline.transformNodes);
            expect(scene.materials).toContain(foil.get());
            expect(scene.textures).toContain(sharedBRDF);
        }
    });

    describe("collisions", () => {
        let havok: HavokPhysicsWithBindings;
        let plugin: HavokPlugin;
        let physics: PhysicsEngine;
        let telescope: SpaceTelescope;

        beforeAll(async () => {
            havok = await createHavokForTests();
        });

        beforeEach(() => {
            plugin = new HavokPlugin(true, havok);
            scene.enablePhysics(Vector3.Zero(), plugin);
            physics = getPhysicsEngineV2(scene);
            telescope = new SpaceTelescope(model, foil, scene);
        });

        afterEach(() => {
            telescope.dispose();
        });

        it("keeps a single static collider until the observer leaves its activation range", () => {
            telescope.update(new Vector3(13e3, 0, 0));
            expect(physics.getBodies()).toHaveLength(0);

            telescope.update(Vector3.Zero());
            expect(physics.getBodies()).toHaveLength(1);
            const [body] = physics.getBodies();
            expect(body?.getMotionType()).toBe(PhysicsMotionType.STATIC);

            telescope.update(new Vector3(11e3, 0, 0));
            expect(physics.getBodies()).toEqual([body]);
            telescope.update(new Vector3(13e3, 0, 0));
            expect(body?.isDisposed).toBe(true);
            expect(physics.getBodies()).toHaveLength(0);

            telescope.update(Vector3.Zero());
            expect(physics.getBodies()).toHaveLength(1);
            expect(physics.getBodies()[0]).not.toBe(body);
        });

        it.each(["departure", "unloading"])("releases each native shape once on %s", (trigger) => {
            // eslint-disable-next-line cosmos/test-observable-behavior -- Havok exposes no public shape inventory. Capture real allocations to cover container children whose lifetime is separate from the body.
            const allocate = vi.spyOn(plugin, "initShape");
            // eslint-disable-next-line cosmos/test-observable-behavior -- Body disposal leaves native child shapes unobservable. Compare releases against real allocations to detect missing or repeated cleanup.
            const release = vi.spyOn(plugin, "disposeShape");
            telescope.update(Vector3.Zero());

            if (trigger === "departure") {
                telescope.update(new Vector3(13e3, 0, 0));
            } else {
                telescope.dispose();
            }

            const allocated = allocate.mock.calls.map(([shape]) => shape);
            const released = new Set(release.mock.calls.map(([shape]) => shape));
            expect(allocated.length).toBeGreaterThan(0);
            expect(release.mock.calls).toHaveLength(allocated.length);
            expect(allocated.every((shape) => released.has(shape))).toBe(true);
            expect(physics.getBodies()).toHaveLength(0);
        });

        it("keeps mirror segments collidable when their orbital pose changes", () => {
            const root = telescope.getTransform();
            const parent = new TransformNode("orbitalPlacement", scene);
            root.parent = parent;
            const mirror = scene.getMeshByName("primaryMirror");
            if (mirror === null) {
                throw new Error("Expected the primary mirror");
            }

            mirror.position.set(2, 3, 4);
            Quaternion.RotationYawPitchRollToRef(0.2, -0.1, 0.3, ensureRotationQuaternion(mirror));
            mirror.scaling.setAll(1.2);
            const segments = createPrimaryMirrorSegments(model.primaryMirror);
            for (const x of [100, 600]) {
                parent.position.set(x, 200, 300);
                Quaternion.RotationYawPitchRollToRef(x / 1000, 0.2, 0.1, ensureRotationQuaternion(parent));
                root.computeWorldMatrix(true);
                telescope.update(root.getAbsolutePosition());
                plugin.executeStep(1 / 60, physics.getBodies());
                const mirrorWorld = mirror.computeWorldMatrix(true);

                for (const index of [0, Math.floor(segments.length / 2), segments.length - 1]) {
                    const segment = segments[index];
                    if (segment === undefined) {
                        throw new Error("Expected mirror segments");
                    }
                    const world = Matrix.Compose(Vector3.OneReadOnly, segment.rotation, segment.position).multiply(
                        mirrorWorld,
                    );
                    expect(castRay(world, new Vector3(0, 0.5, 0), new Vector3(0, -0.5, 0))).toBe(true);
                }
            }
        });

        it("collides on both sides of insulation sheets and leaves the gaps open", () => {
            telescope.update(Vector3.Zero());
            const world = telescope.getTransform().computeWorldMatrix(true);
            const { distance, spacing, count } = model.insulationSheets;
            const firstSheet = 0 - distance;
            for (let index = 0; index < count; index++) {
                const y = firstSheet - index * spacing;
                const above = new Vector3(10, y + 1, 10);
                const below = new Vector3(10, y - 1, 10);
                expect(castRay(world, above, below)).toBe(true);
                expect(castRay(world, below, above)).toBe(true);
            }

            const gap = firstSheet - spacing / 2;
            expect(castRay(world, new Vector3(-20, gap, 10), new Vector3(20, gap, 10))).toBe(false);
            expect(castRay(world, new Vector3(10, 8, -2), new Vector3(10, 8, 2))).toBe(false);
            expect(
                physics.raycast(new Vector3(10, firstSheet + 1, 10), new Vector3(10, firstSheet - 1, 10), {
                    membership: CollisionMask.ENVIRONMENT,
                    collideWith: CollisionMask.EVERYTHING,
                }).hasHit,
            ).toBe(false);
        });

        it("deflects a moving dynamic body off an insulation sheet", () => {
            telescope.update(Vector3.Zero());
            const sheet = 0 - model.insulationSheets.distance;
            const sphere = CreateSphere("collisionProbe", { diameter: 1 }, scene);
            sphere.position.set(10, sheet + 3, 10);
            const probe = new PhysicsAggregate(sphere, PhysicsShapeType.SPHERE, { mass: 1, restitution: 0 }, scene);
            probe.shape.filterMembershipMask = CollisionMask.DYNAMIC_OBJECTS;
            probe.shape.filterCollideMask = CollisionMask.ENVIRONMENT;
            probe.body.setLinearVelocity(new Vector3(0, -5, 0));

            for (let frame = 0; frame < 120; frame++) {
                plugin.executeStep(1 / 60, physics.getBodies());
            }
            expect(sphere.position.y).toBeGreaterThan(sheet);
            expect(sphere.position.y).toBeLessThan(sheet + 2);
            expect(probe.body.getLinearVelocity().y).toBeGreaterThan(0);
            probe.dispose();
        });

        /**
         * @param world Transform from fixture coordinates to the physics world.
         * @param from Start of the ray in fixture coordinates.
         * @param to End of the ray in fixture coordinates.
         * @returns Whether a dynamic object would hit a collider along the ray.
         */
        function castRay(world: Readonly<Matrix>, from: Readonly<Vector3>, to: Readonly<Vector3>): boolean {
            return physics.raycast(Vector3.TransformCoordinates(from, world), Vector3.TransformCoordinates(to, world), {
                membership: CollisionMask.DYNAMIC_OBJECTS,
                collideWith: CollisionMask.ENVIRONMENT,
            }).hasHit;
        }
    });
});
