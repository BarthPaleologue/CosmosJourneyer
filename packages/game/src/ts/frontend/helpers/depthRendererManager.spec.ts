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

import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DepthRendererManager } from "./depthRendererManager";

describe("DepthRendererManager lifecycle", () => {
    let engine: NullEngine;
    let scene: Scene;
    let camera: FreeCamera;
    beforeEach(() => {
        engine = new NullEngine();
        scene = new Scene(engine);
        camera = new FreeCamera("camera", Vector3.Zero(), scene);
    });
    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    it("releases its depth renderers and unregisters observers when disposed explicitly", async () => {
        const resizeObservers = engine.onResizeObservable.observers.length;
        const cameraObservers = scene.onCameraRemovedObservable.observers.length;
        const manager = new DepthRendererManager(scene);
        const depthMap = manager.getDepthRenderer(camera).getDepthMap();
        const onDepthMapDisposed = vi.fn();
        depthMap.onDisposeObservable.add(onDepthMapDisposed);
        manager.dispose();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(onDepthMapDisposed).toHaveBeenCalledOnce();
        expect(depthMap.getInternalTexture()).toBeNull();
        expect(engine.onResizeObservable.observers.length).toBe(resizeObservers);
        expect(scene.onCameraRemovedObservable.observers.length).toBe(cameraObservers);
    });

    it("disposes the manager and releases the engine resize observer when its scene is destroyed", async () => {
        const resizeObservers = engine.onResizeObservable.observers.length;
        const manager = new DepthRendererManager(scene);
        const depthMap = manager.getDepthRenderer(camera).getDepthMap();
        const onDepthMapDisposed = vi.fn();
        depthMap.onDisposeObservable.add(onDepthMapDisposed);
        scene.dispose();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(onDepthMapDisposed).toHaveBeenCalledOnce();
        expect(depthMap.getInternalTexture()).toBeNull();
        expect(engine.onResizeObservable.observers.length).toBe(resizeObservers);
    });
});

describe("DepthRendererManager material overrides", () => {
    let engine: NullEngine;
    let scene: Scene;
    beforeEach(() => {
        engine = new NullEngine();
        scene = new Scene(engine);
    });
    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    it("uses the custom material for existing cameras and cameras created later", () => {
        const first = new FreeCamera("first", Vector3.Zero(), scene);
        const manager = new DepthRendererManager(scene);
        const mesh = CreateBox("proxy", {}, scene);
        const material = new StandardMaterial("depth", scene);
        manager.setMaterialForRendering(mesh, material);
        const second = new FreeCamera("second", Vector3.Zero(), scene);
        for (const camera of [first, second]) {
            manager.setActiveCamera(camera);
            const pass = manager.getDepthRenderer(camera).getDepthMap().renderPassId;
            expect(mesh.getMaterialForRenderPass(pass)).toBe(material);
        }
    });

    it("forgets destroyed proxies and releases material overrides on disposal", () => {
        const first = new FreeCamera("first", Vector3.Zero(), scene);
        const manager = new DepthRendererManager(scene);
        const disposed = CreateBox("destroyed proxy", {}, scene);
        const live = CreateBox("live proxy", {}, scene);
        const material = new StandardMaterial("depth", scene);
        manager.setMaterialForRendering(disposed, material);
        manager.setMaterialForRendering(live, material);
        disposed.dispose();
        const camera = new FreeCamera("new camera", Vector3.Zero(), scene);
        const pass = manager.getDepthRenderer(camera).getDepthMap().renderPassId;
        expect(disposed.getMaterialForRenderPass(pass)).toBeUndefined();
        expect(live.getMaterialForRenderPass(pass)).toBe(material);
        const firstPass = manager.getDepthRenderer(first).getDepthMap().renderPassId;
        manager.dispose();
        expect(live.getMaterialForRenderPass(firstPass)).toBeUndefined();
        expect(live.getMaterialForRenderPass(pass)).toBeUndefined();
    });
});
