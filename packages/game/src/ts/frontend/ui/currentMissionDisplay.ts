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

import type { TFunction } from "i18next";

import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import { pressInteractionToStrings } from "@/frontend/helpers/inputControlsString";
import type { Mission, MissionTypePresentationLookup } from "@/frontend/missions/mission";
import type { MissionContext } from "@/frontend/missions/missionContext";
import type { Player } from "@/frontend/player/player";
import { SpaceShipControlsInputs } from "@/frontend/spaceship/spaceShipControlsInputs";

import { getGlobalKeyboardLayoutMap } from "@/utils/keyboardAPI";

export class CurrentMissionDisplay {
    readonly rootNode: HTMLElement;

    private readonly missionPanel: HTMLElement;

    private readonly missionPanelTitle: HTMLElement;
    private readonly missionPanelDescription: HTMLElement;
    private readonly missionPanelNextTask: HTMLElement;

    private readonly buttonContainer: HTMLElement;

    private readonly previousMissionButton: HTMLElement;
    private readonly missionCounter: HTMLElement;
    private readonly nextMissionButton: HTMLElement;

    private activeMission: Mission | null = null;
    private knownCurrentMissionCount = 0;

    private readonly player: Player;

    private readonly missions: MissionTypePresentationLookup;

    private readonly t: TFunction;

    constructor(
        player: Player,
        universeBackend: UniverseBackend,
        missions: MissionTypePresentationLookup,
        soundPlayer: ISoundPlayer,
        t: TFunction,
    ) {
        this.player = player;
        this.missions = missions;

        this.t = t;

        this.rootNode = document.createElement("div");
        this.rootNode.classList.add("currentMissionDisplay", "flex-column");

        this.missionPanel = document.createElement("div");
        this.missionPanel.classList.add("missionPanel", "flex-column");
        this.rootNode.appendChild(this.missionPanel);

        this.missionPanelTitle = document.createElement("h2");
        this.missionPanel.appendChild(this.missionPanelTitle);

        this.missionPanelDescription = document.createElement("p");
        this.missionPanel.appendChild(this.missionPanelDescription);

        this.missionPanelNextTask = document.createElement("p");
        this.missionPanel.appendChild(this.missionPanelNextTask);

        this.buttonContainer = document.createElement("div");
        this.buttonContainer.classList.add("buttonContainer");
        this.rootNode.appendChild(this.buttonContainer);

        this.previousMissionButton = document.createElement("p");
        this.buttonContainer.appendChild(this.previousMissionButton);

        const previousSpan = document.createElement("span");
        previousSpan.innerText = this.t("missions:common:previous");
        this.previousMissionButton.appendChild(previousSpan);

        this.missionCounter = document.createElement("p");
        this.buttonContainer.appendChild(this.missionCounter);

        this.nextMissionButton = document.createElement("p");
        this.buttonContainer.appendChild(this.nextMissionButton);

        const nextSpan = document.createElement("span");
        nextSpan.innerText = this.t("missions:common:next");
        this.nextMissionButton.appendChild(nextSpan);

        void getGlobalKeyboardLayoutMap().then((keyboardLayoutMap) => {
            pressInteractionToStrings(SpaceShipControlsInputs.map.previousMission, keyboardLayoutMap).forEach((key) => {
                const previousKeySpan = document.createElement("span");
                previousKeySpan.classList.add("keySpan");
                previousKeySpan.innerText = key;
                this.previousMissionButton.appendChild(previousKeySpan);
            });

            pressInteractionToStrings(SpaceShipControlsInputs.map.nextMission, keyboardLayoutMap).forEach((key) => {
                const nextKeySpan = document.createElement("span");
                nextKeySpan.classList.add("keySpan");
                nextKeySpan.innerText = key;
                this.nextMissionButton.appendChild(nextKeySpan);
            });
        });

        const firstMission = this.player.currentMissions[0];
        if (firstMission === undefined) {
            this.setNoMissionActive();
        } else {
            this.setMission(firstMission, universeBackend);
        }
        this.knownCurrentMissionCount = this.player.currentMissions.length;

        SpaceShipControlsInputs.map.previousMission.on("complete", () => {
            this.setPreviousMission(universeBackend);
            this.previousMissionButton.animate(
                [{ transform: "scale(1)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }],
                {
                    duration: 200,
                    easing: "ease",
                },
            );
            soundPlayer.playNow("click");
        });

        SpaceShipControlsInputs.map.nextMission.on("complete", () => {
            this.setNextMission(universeBackend);
            this.nextMissionButton.animate(
                [{ transform: "scale(1)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }],
                {
                    duration: 200,
                    easing: "ease",
                },
            );
            soundPlayer.playNow("click");
        });
    }

    public update(
        context: MissionContext,
        keyboardLayout: Map<string, string>,
        universeBackend: UniverseBackend,
    ): void {
        const currentMissionCount = this.player.currentMissions.length;
        const newestCurrentMission = this.player.currentMissions.at(-1);
        if (currentMissionCount > this.knownCurrentMissionCount && newestCurrentMission !== undefined) {
            this.setMission(newestCurrentMission, universeBackend);
        }
        this.knownCurrentMissionCount = currentMissionCount;

        const allMissions = this.getAllMissions();
        this.buttonContainer.hidden = allMissions.length <= 1;

        if (this.activeMission === null && this.player.currentMissions[0] !== undefined) {
            this.setMission(this.player.currentMissions[0], universeBackend);
        } else if (this.activeMission === null && allMissions.length !== 0) {
            const defaultMission = allMissions.at(0);
            if (defaultMission !== undefined) {
                this.setMission(defaultMission, universeBackend);
            } else {
                this.setNoMissionActive();
            }
        }

        if (this.activeMission === null) {
            return;
        }

        if (!allMissions.includes(this.activeMission)) {
            const defaultMission = allMissions.at(0);
            if (defaultMission !== undefined) {
                this.setMission(defaultMission, universeBackend);
            } else {
                this.setNoMissionActive();
            }
            return;
        }

        this.updateMissionCounter();
        this.rootNode.classList.toggle("completed", this.activeMission.tree.isCompleted());

        const nextTaskText = this.activeMission.describeNextTask(context, keyboardLayout, universeBackend, this.t);
        if (nextTaskText !== this.missionPanelNextTask.textContent) {
            this.missionPanelNextTask.textContent = nextTaskText;
        }
    }

    public setNextMission(universeBackend: UniverseBackend): void {
        if (this.activeMission === null) {
            return;
        }

        const allMissions = this.getAllMissions();
        const currentMissionIndex = allMissions.indexOf(this.activeMission);
        if (currentMissionIndex === -1) {
            const defaultMission = allMissions.at(0);
            if (defaultMission !== undefined) {
                this.setMission(defaultMission, universeBackend);
            } else {
                this.setNoMissionActive();
            }
            return;
        }

        const nextMission = allMissions.at(currentMissionIndex + 1);
        if (nextMission === undefined) {
            return;
        }

        this.setMission(nextMission, universeBackend);
    }

    public setPreviousMission(universeBackend: UniverseBackend): void {
        if (this.activeMission === null) {
            return;
        }

        const allMissions = this.getAllMissions();
        const currentMissionIndex = allMissions.indexOf(this.activeMission);
        if (currentMissionIndex === -1) {
            const defaultMission = allMissions.at(0);
            if (defaultMission !== undefined) {
                this.setMission(defaultMission, universeBackend);
            } else {
                this.setNoMissionActive();
            }
            return;
        }

        if (currentMissionIndex === 0) {
            return;
        }

        const previousMission = allMissions.at(currentMissionIndex - 1);
        if (previousMission === undefined) {
            return;
        }

        this.setMission(previousMission, universeBackend);
    }

    private setMission(mission: Mission, universeBackend: UniverseBackend): void {
        this.activeMission = mission;
        this.missionPanelTitle.innerText = mission.getTypeString(this.t, this.missions);
        this.missionPanelDescription.innerText = mission.describe(universeBackend, this.t);

        this.updateMissionCounter();
    }

    private getAllMissions(): Array<Mission> {
        return this.player.completedMissions.concat(this.player.currentMissions);
    }

    private updateMissionCounter(): void {
        if (this.activeMission === null) {
            this.missionCounter.innerText = "0/0";
            return;
        }

        const allMissions = this.getAllMissions();
        const missionIndex = allMissions.indexOf(this.activeMission);
        this.missionCounter.innerText = `${missionIndex + 1}/${allMissions.length}`;
    }

    private setNoMissionActive(): void {
        this.activeMission = null;

        this.missionPanelTitle.innerText = this.t("missions:common:noActiveMission");
        this.missionPanelDescription.innerText = this.t("missions:common:whereToGetMissions");
        this.missionCounter.innerText = "0/0";

        this.rootNode.classList.remove("completed");
    }

    public dispose(): void {
        this.rootNode.remove();
    }
}
