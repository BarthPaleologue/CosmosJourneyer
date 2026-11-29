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

import { seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";
import { assertUnreachable } from "@cosmos-journeyer/typescript";

import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";

import informationIcon from "@assets/icons/information.webp";
import explorationIcon from "@assets/icons/space-exploration.webp";
import spaceStationIcon from "@assets/icons/space-station.webp";
import spaceshipIcon from "@assets/icons/spaceship_gear.webp";

export type NotificationOrigin = "general" | "spaceship" | "exploration" | "space-station";

export type NotificationIntent = "info" | "success" | "warning" | "error";

export class Notification {
    private progressSeconds = seconds(0);
    private readonly progressDurationSeconds: Seconds;
    private removalProgressSeconds = seconds(0);
    private readonly removalDurationSeconds = seconds(0.5);

    readonly htmlRoot: HTMLDivElement;

    private isBeingRemoved = false;

    constructor(
        origin: NotificationOrigin,
        intent: NotificationIntent,
        text: string,
        durationSeconds: Seconds,
        soundPlayer: ISoundPlayer,
        container: HTMLDivElement,
        documentRef: Document,
    ) {
        const doc = documentRef;

        this.htmlRoot = doc.createElement("div");
        this.htmlRoot.classList.add("notification", origin);

        const contentContainer = doc.createElement("div");
        contentContainer.classList.add("notification-content");
        this.htmlRoot.appendChild(contentContainer);

        const iconNode = doc.createElement("img");
        switch (origin) {
            case "general":
                iconNode.src = informationIcon;
                break;
            case "spaceship":
                iconNode.src = spaceshipIcon;
                break;
            case "exploration":
                iconNode.src = explorationIcon;
                break;
            case "space-station":
                iconNode.src = spaceStationIcon;
                break;
            default:
                assertUnreachable(origin);
        }
        iconNode.classList.add("notification-icon");
        contentContainer.appendChild(iconNode);

        const textNode = doc.createElement("p");
        textNode.textContent = text;
        contentContainer.appendChild(textNode);

        const progress = doc.createElement("div");
        progress.classList.add("notification-progress");

        const progressBar = doc.createElement("div");
        progressBar.classList.add("notification-progress-bar");
        progress.appendChild(progressBar);

        this.htmlRoot.appendChild(progress);

        container.appendChild(this.htmlRoot);

        switch (intent) {
            case "info":
                soundPlayer.playNow("info");
                break;
            case "success":
                soundPlayer.playNow("success");
                break;
            case "warning":
                soundPlayer.playNow("warning");
                break;
            case "error":
                soundPlayer.playNow("error");
                break;
            default:
                assertUnreachable(intent);
        }

        // animate progress bar
        progressBar.style.animation = `progress ${durationSeconds}s linear`;
        this.progressDurationSeconds = durationSeconds;
    }

    update(deltaSeconds: Seconds): void {
        if (this.progressSeconds < this.progressDurationSeconds) {
            this.progressSeconds = seconds(this.progressSeconds + deltaSeconds);
        } else {
            this.removalProgressSeconds = seconds(this.removalProgressSeconds + deltaSeconds);
        }
    }

    getProgress(): number {
        return Math.max(0, Math.min(1, this.progressSeconds / this.progressDurationSeconds));
    }

    startRemoval(): void {
        this.isBeingRemoved = true;
        this.htmlRoot.style.animation = `popOut ${this.removalDurationSeconds}s ease-in-out`;
    }

    hasRemovalStarted(): boolean {
        return this.isBeingRemoved;
    }

    getRemovalProgress(): number {
        return Math.max(0, Math.min(1, this.removalProgressSeconds / this.removalDurationSeconds));
    }

    dispose(): void {
        this.htmlRoot.remove();
    }
}
