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

import "@styles/index.css";

import "@babylonjs/node-editor";

import { PhysicsViewer, Tools } from "@babylonjs/core";
import type { Scene } from "@babylonjs/core";
import { ShowInspector } from "@babylonjs/inspector";

import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { createRenderingEngine } from "@/frontend/helpers/createRenderingEngine";
import { LoadingScreen } from "@/frontend/helpers/loadingScreen";
import { alertModal } from "@/frontend/ui/dialogModal";

import { I18n } from "@/i18n";

import { LoadingProgressMonitor } from "./frontend/assets/loadingProgressMonitor";
import { enableHardwareDepthView } from "./playgrounds/hardwareDepthView";
import { PlaygroundRegistry } from "./playgrounds/playgroundRegistry";
import { renderQrCodeOverlay } from "./playgrounds/utils";

declare const __DEV_SERVER_IP__: string | undefined;

// Make the scene available in the browser console
declare global {
    interface Window {
        scene: Scene;
    }
}

await startPlayground();

/** Starts the requested scene after initializing the renderer. */
async function startPlayground(): Promise<void> {
    const canvas = document.createElement("canvas");
    document.body.appendChild(canvas);

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const t = (await I18n.New()).getT();
    const engineResult = await createRenderingEngine(canvas);
    if (!engineResult.success) {
        await alertModal(engineResult.error.message, new SoundPlayerMock(), t);
        return;
    }
    const engine = engineResult.value;
    const loadingScreen = new LoadingScreen(canvas, t);

    engine.loadingScreen = loadingScreen;
    engine.displayLoadingUI();

    const computeUpdate = (): void => {
        // Keep the engine ticking for compute shaders before a scene renders.
    };
    engine.runRenderLoop(computeUpdate);

    const urlParams = new URLSearchParams(window.location.search);
    const requestedScene = urlParams.get("scene") ?? "";

    const playgroundRegistry = new PlaygroundRegistry();

    const sceneBuilder = playgroundRegistry.get(requestedScene);

    const loadingProgressMonitor = new LoadingProgressMonitor();
    loadingProgressMonitor.addProgressCallback((startedTaskCount, completedTaskCount) => {
        loadingScreen.setProgress(startedTaskCount, completedTaskCount);
        loadingScreen.loadingUIText = `Loading ${requestedScene} (${completedTaskCount}/${startedTaskCount})`;
    });

    loadingProgressMonitor.startTask();
    const scene = await sceneBuilder(engine, loadingProgressMonitor);
    window.scene = scene;
    loadingProgressMonitor.completeTask();

    if (urlParams.has("depth")) {
        await enableHardwareDepthView(scene);
    }

    if (urlParams.get("debug") !== null) {
        let inspector = ShowInspector(scene, { layoutMode: "overlay" });
        document.addEventListener("keypress", (e) => {
            if (e.key === "i") {
                if (!inspector.isDisposed) {
                    void inspector.dispose();
                } else {
                    inspector = ShowInspector(scene, { layoutMode: "overlay" });
                }
            }
        });
    }

    if (urlParams.get("physicsViewer") !== null) {
        const physicsViewer = new PhysicsViewer(scene);
        scene.onBeforeRenderObservable.add(() => {
            // Bodies may live on TransformNode roots (e.g. module content with a shape container), not only on meshes.
            for (const node of [...scene.meshes, ...scene.transformNodes]) {
                const physicsBody = node.physicsBody;
                if (!physicsBody) {
                    continue;
                }

                physicsViewer.showBody(physicsBody);
            }
        });
    }

    if (urlParams.get("qr") !== null) {
        const currentUrl = new URL(window.location.href);
        currentUrl.searchParams.delete("qr");
        const localNetworkAddress =
            typeof __DEV_SERVER_IP__ === "string" && __DEV_SERVER_IP__.length > 0 ? __DEV_SERVER_IP__ : undefined;
        if (
            localNetworkAddress !== undefined &&
            (currentUrl.hostname === "localhost" ||
                currentUrl.hostname === "127.0.0.1" ||
                currentUrl.hostname === "[::1]")
        ) {
            currentUrl.hostname = localNetworkAddress;
        }

        const qrUrl = currentUrl.toString();
        await renderQrCodeOverlay(qrUrl);
    }

    const maxFrameCounter = urlParams.get("freeze");
    const maxFrameCounterValue = Number(maxFrameCounter);
    if (maxFrameCounter !== null && !isNaN(maxFrameCounterValue)) {
        engine.getDeltaTime = (): number => 0; // Disable delta time to freeze the scene
        window.performance.now = (): number => 0; // Babylon advances skeletal animations on PrecisionDate.Now (wall clock); pin it so the frozen pose is deterministic
        let frameCounter = 0;
        scene.onAfterRenderObservable.add(() => {
            frameCounter++;
            if (frameCounter >= maxFrameCounterValue) {
                engine.stopRenderLoop();
                canvas.dataset["frozen"] = "1";
                return;
            }
        });
    }

    scene.onAfterRenderObservable.addOnce(() => {
        canvas.dataset["ready"] = "1";
    });

    scene.executeWhenReady(() => {
        engine.loadingScreen.hideLoadingUI();
        engine.stopRenderLoop(computeUpdate);
        engine.runRenderLoop(() => {
            scene.render();
        });
    });

    window.addEventListener("resize", () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        engine.resize(true);
    });

    document.addEventListener("keypress", (e) => {
        if (e.key === "p") {
            // take screenshot
            if (scene.activeCamera === null) {
                return;
            }
            Tools.CreateScreenshot(engine, scene.activeCamera, { precision: 1 });
        }
    });
}
