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

import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Observable } from "@babylonjs/core/Misc/observable";
import type { Scene } from "@babylonjs/core/scene";
import { seconds } from "@cosmos-journeyer/physics";
import { ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import type { UniverseObjectId } from "@cosmos-journeyer/universe-model";
import type { TFunction } from "i18next";

import type { ISaveBackend } from "@/backend/save/saveBackend";
import { getLatestSaveFromBackend } from "@/backend/save/saveHelpers";
import type { StarSystemContentModel, UniverseBackend } from "@/backend/universe/universeBackend";

import type { ISoundPlayer } from "@/frontend/audio/soundPlayer";
import type { DefaultControls } from "@/frontend/controls/defaultControls/defaultControls";
import { TransformTranslationAnimation } from "@/frontend/helpers/animations/translation";
import {
    positionNearObjectAsteroidField,
    positionNearObjectWithStarVisible,
} from "@/frontend/helpers/positionNearObject";
import { alignRotationToRef } from "@/frontend/helpers/rotation";
import { getDeltaSeconds } from "@/frontend/helpers/time";
import { setRotationQuaternion } from "@/frontend/helpers/transform";
import type { StarSystemView } from "@/frontend/starSystemView";

import { getVestaModel } from "@/modules/vesta/vesta";

import packageInfo from "../../../../package.json";
import { CustomAnimation } from "../helpers/animations/customAnimation";
import { easeInOutQuadratic } from "../helpers/animations/interpolations";
import { createOfficialOriginNotice, toOriginLocation } from "./officialOriginNotice";
import type { SidePanels } from "./sidePanels";

export class MainMenu {
    readonly scene: Scene;
    readonly controls: DefaultControls;

    readonly starSystemView: StarSystemView;
    readonly systemContentModel: DeepReadonly<StarSystemContentModel>;

    readonly onStartObservable = new Observable<void>();
    readonly onContributeObservable = new Observable<void>();
    readonly onCreditsObservable = new Observable<void>();
    readonly onAboutObservable = new Observable<void>();
    readonly onVisibilityChanged = new Observable<void>();

    private readonly htmlRoot: HTMLElement;
    private readonly title: HTMLElement;
    private readonly version: HTMLElement;

    private readonly startButton: HTMLElement;
    private readonly continueButton: HTMLElement;
    private readonly loadSaveButton: HTMLElement;
    private readonly settingsButton: HTMLElement;
    private readonly tutorialsButton: HTMLElement;
    private readonly contributeButton: HTMLElement;
    private readonly creditsButton: HTMLElement;
    private readonly aboutButton: HTMLElement;
    private readonly menuItems: HTMLElement;

    private readonly sidePanels: SidePanels;
    private readonly saveBackend: ISaveBackend;

    private readonly universeObjectId: UniverseObjectId;

    private readonly startAnimationDurationSeconds = seconds(5);

    private createMainMenuHTML(t: TFunction): {
        htmlRoot: HTMLElement;
        title: HTMLElement;
        version: HTMLElement;
        startButton: HTMLElement;
        continueButton: HTMLElement;
        loadSaveButton: HTMLElement;
        settingsButton: HTMLElement;
        tutorialsButton: HTMLElement;
        contributeButton: HTMLElement;
        creditsButton: HTMLElement;
        aboutButton: HTMLElement;
        menuItems: HTMLElement;
    } {
        const mainMenuDiv = document.createElement("div");
        mainMenuDiv.className = "mainMenu";

        // Create title
        const title = document.createElement("h1");
        title.textContent = "Cosmos Journeyer";
        mainMenuDiv.appendChild(title);

        // Create version paragraph
        const versionP = document.createElement("p");
        versionP.className = "version";
        const versionLink = document.createElement("a");
        versionLink.target = "_blank";
        versionLink.href = "https://github.com/BarthPaleologue/CosmosJourneyer/releases";
        versionP.appendChild(versionLink);
        mainMenuDiv.appendChild(versionP);

        // Create menu items list
        const menuItemsUl = document.createElement("ul");
        menuItemsUl.className = "leftSideMenu";

        const continueButton = document.createElement("li");
        continueButton.textContent = t("mainMenu:continue");
        continueButton.style.display = "none";
        menuItemsUl.appendChild(continueButton);

        const startButton = document.createElement("li");
        startButton.textContent = t("mainMenu:newJourney");
        menuItemsUl.appendChild(startButton);

        const loadSaveButton = document.createElement("li");
        loadSaveButton.textContent = t("mainMenu:loadSave");
        menuItemsUl.appendChild(loadSaveButton);

        const settingsButton = document.createElement("li");
        settingsButton.textContent = t("mainMenu:settings");
        menuItemsUl.appendChild(settingsButton);

        const tutorialsButton = document.createElement("li");
        tutorialsButton.textContent = t("mainMenu:tutorials");
        menuItemsUl.appendChild(tutorialsButton);

        const contributeButton = document.createElement("li");
        contributeButton.textContent = t("mainMenu:contribute");
        menuItemsUl.appendChild(contributeButton);

        const creditsButton = document.createElement("li");
        creditsButton.textContent = t("mainMenu:credits");
        menuItemsUl.appendChild(creditsButton);

        const aboutButton = document.createElement("li");
        aboutButton.textContent = t("mainMenu:about");
        menuItemsUl.appendChild(aboutButton);

        mainMenuDiv.appendChild(menuItemsUl);

        return {
            htmlRoot: mainMenuDiv,
            title: title,
            version: versionP,
            startButton: startButton,
            continueButton: continueButton,
            loadSaveButton: loadSaveButton,
            settingsButton: settingsButton,
            tutorialsButton: tutorialsButton,
            contributeButton: contributeButton,
            creditsButton: creditsButton,
            aboutButton: aboutButton,
            menuItems: menuItemsUl,
        };
    }

    constructor(
        sidePanels: SidePanels,
        starSystemView: StarSystemView,
        saveBackend: ISaveBackend,
        universeBackend: UniverseBackend,
        soundPlayer: ISoundPlayer,
        t: TFunction,
    ) {
        this.sidePanels = sidePanels;
        this.saveBackend = saveBackend;
        this.starSystemView = starSystemView;

        this.scene = this.starSystemView.scene;
        this.controls = this.starSystemView.getDefaultControls();

        this.starSystemView.setUIEnabled(false);

        const vestaModel = getVestaModel().starSystem;

        const mainMenuStartingPlanet = {
            systemCoordinates: vestaModel.coordinates,
            planetId: "aphrodite",
        };

        const systemContent = universeBackend.getSystemContentModelAt(mainMenuStartingPlanet.systemCoordinates);
        if (systemContent === null) {
            throw new Error(`Cannot find main menu system ${JSON.stringify(mainMenuStartingPlanet.systemCoordinates)}`);
        }

        const object = systemContent.system.planets.find((planet) => planet.id === mainMenuStartingPlanet.planetId);
        if (object === undefined) {
            throw new Error(
                `Cannot find main menu planet ${mainMenuStartingPlanet.planetId} in ${systemContent.system.name}`,
            );
        }

        this.universeObjectId = {
            systemCoordinates: systemContent.system.coordinates,
            idInSystem: object.id,
        };

        this.systemContentModel = systemContent;

        // Create and append the main menu HTML structure
        const elements = this.createMainMenuHTML(t);
        this.htmlRoot = elements.htmlRoot;
        this.title = elements.title;
        this.version = elements.version;
        this.startButton = elements.startButton;
        this.continueButton = elements.continueButton;
        this.loadSaveButton = elements.loadSaveButton;
        this.settingsButton = elements.settingsButton;
        this.tutorialsButton = elements.tutorialsButton;
        this.contributeButton = elements.contributeButton;
        this.creditsButton = elements.creditsButton;
        this.aboutButton = elements.aboutButton;
        this.menuItems = elements.menuItems;

        const officialOriginNotice = createOfficialOriginNotice(t, toOriginLocation(window.location));
        if (officialOriginNotice !== null) {
            this.htmlRoot.appendChild(officialOriginNotice);
        }

        this.htmlRoot.style.display = "none";
        document.body.appendChild(this.htmlRoot);

        // Set version text content
        const childLink = this.version.querySelector("a");
        if (childLink === null) {
            throw new Error("version link does not exist!");
        }
        childLink.textContent = `Alpha ${packageInfo.version}`;

        // Add sound events to all menu items
        const allMenuItems = [
            this.startButton,
            this.continueButton,
            this.loadSaveButton,
            this.settingsButton,
            this.tutorialsButton,
            this.contributeButton,
            this.creditsButton,
            this.aboutButton,
        ];

        allMenuItems.forEach((li) => {
            // on mouse hover, play a sound
            li.addEventListener("mouseenter", () => {
                soundPlayer.playNow("hover");
            });

            // on click, play a sound
            li.addEventListener("click", () => {
                soundPlayer.playNow("click");
            });
        });

        this.startButton.addEventListener("click", () => {
            this.startAnimation(() => this.onStartObservable.notifyObservers());
        });

        this.continueButton.addEventListener("click", async () => {
            const latestSave = await getLatestSaveFromBackend(this.saveBackend);
            if (latestSave === null) {
                return;
            }
            this.hide();
            this.sidePanels.loadSavePanel.content.onLoadSaveObservable.notifyObservers(latestSave);
        });

        this.loadSaveButton.addEventListener("click", async () => {
            await this.sidePanels.toggleActivePanel("load_save");
        });

        this.sidePanels.loadSavePanel.content.onLoadSaveObservable.add(() => {
            this.hide();
        });

        this.settingsButton.addEventListener("click", async () => {
            await this.sidePanels.toggleActivePanel("settings");
        });

        this.tutorialsButton.addEventListener("click", async () => {
            await this.sidePanels.toggleActivePanel("tutorials");
        });

        this.contributeButton.addEventListener("click", async () => {
            await this.sidePanels.toggleActivePanel("contribute");
            this.onContributeObservable.notifyObservers();
        });

        this.creditsButton.addEventListener("click", async () => {
            await this.sidePanels.toggleActivePanel("credits");
            this.onCreditsObservable.notifyObservers();
        });

        this.aboutButton.addEventListener("click", async () => {
            await this.sidePanels.toggleActivePanel("about");
            this.onAboutObservable.notifyObservers();
        });
    }

    async init(): Promise<Result<void, Error>> {
        const starSystemResult = await this.starSystemView.loadStarSystem(this.systemContentModel);
        if (!starSystemResult.success) {
            return starSystemResult;
        }

        await this.syncContinueButton();

        this.starSystemView.onInitStarSystem.addOnce(async () => {
            await this.starSystemView.switchToDefaultControls(false);
            const nbRadius = this.systemContentModel.system.stellarObjects[0].type === "blackHole" ? 8 : 2;
            const targetObject = this.starSystemView
                .getStarSystem()
                .getOrbitalObjectById(this.universeObjectId.idInSystem);
            if (targetObject === undefined) {
                throw new Error(`Could not find object with ID ${JSON.stringify(this.universeObjectId)}`);
            }
            positionNearObjectWithStarVisible(
                this.controls,
                targetObject,
                this.starSystemView.getStarSystem(),
                nbRadius,
            );
        });

        this.starSystemView.targetCursorLayer.setEnabled(false);

        this.show();

        return ok(undefined);
    }

    private async syncContinueButton(): Promise<void> {
        const latestSave = await getLatestSaveFromBackend(this.saveBackend);
        this.continueButton.style.display = latestSave === null ? "none" : "";
    }

    private startAnimation(onAnimationFinished: () => void): void {
        this.sidePanels.hideActivePanel();

        const starSystemController = this.starSystemView.getStarSystem();

        const orbitalObject = starSystemController.getOrbitalObjectById(this.universeObjectId.idInSystem);
        const celestialBody = starSystemController.getCelestialBodies().find((body) => body === orbitalObject);
        if (celestialBody === undefined) {
            throw new Error("No corresponding celestial body found");
        }
        const newForward = celestialBody
            .getTransform()
            .getAbsolutePosition()
            .subtract(this.controls.getTransform().getAbsolutePosition())
            .normalize();

        const initialRotation = this.controls.getTransform().rotationQuaternion?.clone() ?? Quaternion.Identity();
        const localForward = Vector3.Forward(this.scene.useRightHandedSystem);
        const finalRotation = Quaternion.Identity();
        alignRotationToRef(initialRotation, localForward, newForward, finalRotation);

        const ringVolume = starSystemController.getRingVolumesForBody(celestialBody.model.id)[0];
        let targetPosition: Vector3;
        if (ringVolume !== undefined) {
            targetPosition = positionNearObjectAsteroidField(ringVolume, starSystemController, 0.9);
        } else {
            targetPosition = celestialBody
                .getTransform()
                .getAbsolutePosition()
                .subtract(this.controls.getTransform().getAbsolutePosition())
                .normalize()
                .scale(celestialBody.getBoundingRadius() * 2)
                .add(celestialBody.getTransform().getAbsolutePosition());
        }

        const rotationAnimation = CustomAnimation.FromTo(
            initialRotation,
            finalRotation,
            (a, b, t) => Quaternion.Slerp(a, b, t),
            this.startAnimationDurationSeconds,
            { easing: easeInOutQuadratic },
        );
        const translationAnimation = new TransformTranslationAnimation(
            this.controls.getTransform(),
            targetPosition,
            this.startAnimationDurationSeconds,
        );

        this.title.animate(
            [
                {
                    marginTop: this.title.style.marginTop,
                    opacity: 1,
                },
                {
                    marginTop: "30vh",
                    opacity: 0,
                },
            ],
            {
                duration: this.startAnimationDurationSeconds * 1000,
                easing: "ease-in-out",
                fill: "forwards",
            },
        );

        const animationCallback = (): void => {
            const deltaTime = getDeltaSeconds(this.scene.getEngine());

            if (!translationAnimation.isFinished()) {
                translationAnimation.update(deltaTime);
            }
            if (!rotationAnimation.isFinished()) {
                rotationAnimation.update(deltaTime);
                setRotationQuaternion(this.controls.getTransform(), rotationAnimation.getCurrentValue());
            } else {
                this.scene.onBeforeRenderObservable.removeCallback(animationCallback);
                this.htmlRoot.style.display = "none";
                this.onVisibilityChanged.notifyObservers();

                this.starSystemView.setUIEnabled(true);
                onAnimationFinished();

                return;
            }
        };

        this.scene.onBeforeRenderObservable.add(animationCallback, undefined, true);

        this.hideMenu();
        this.hideVersion();
    }

    private hideVersion(): void {
        this.version.style.transform = "translateY(100%)";
    }

    private showVersion(): void {
        this.version.style.transform = "";
    }

    private hideMenu(): void {
        this.menuItems.style.left = "-20%";
    }

    private showMenu(): void {
        this.menuItems.style.left = "";
    }

    public show(): void {
        this.showVersion();
        this.showMenu();
        this.htmlRoot.style.display = "block";
        this.onVisibilityChanged.notifyObservers();
        this.starSystemView.setUIEnabled(false);
    }

    public hide(): void {
        this.hideVersion();
        this.hideMenu();
        this.sidePanels.hideActivePanel();
        this.htmlRoot.style.display = "none";
        this.onVisibilityChanged.notifyObservers();
    }

    public isVisible(): boolean {
        return this.htmlRoot.style.display !== "none";
    }
}
