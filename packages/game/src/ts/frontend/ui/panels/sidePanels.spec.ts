// @vitest-environment jsdom

import type { TFunction } from "i18next";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { I18n } from "@/i18n";

import { AboutPanel } from "./aboutPanel";
import { ContributePanel } from "./contributePanel";
import { CreditsPanel } from "./creditsPanel";
import { SettingsPanel } from "./settingsPanel";
import { TutorialsPanel } from "./tutorialsPanel";

describe("translated side panels", () => {
    let t: TFunction;

    beforeAll(async () => {
        t = (await I18n.New()).getT();
    });

    it("builds each panel with its translated title", () => {
        const music = { getVolume: () => 1, setSoundtrackVolume: vi.fn() };

        const panels = [
            [new SettingsPanel(music, t), "sidePanel:settings"],
            [new TutorialsPanel(t), "sidePanel:tutorials"],
            [new ContributePanel(t), "sidePanel:contribute"],
            [new CreditsPanel(t), "sidePanel:credits"],
            [new AboutPanel(t), "sidePanel:about"],
        ] as const;

        panels.forEach(([panel, titleKey]) => {
            expect(panel.htmlRoot.querySelector("h2")?.textContent).toBe(t(titleKey));
        });
    });

    it("shows the current volume and forwards changes from the slider", () => {
        const music = { getVolume: () => 0.4, setSoundtrackVolume: vi.fn() };
        const panel = new SettingsPanel(music, t);
        const slider = panel.htmlRoot.querySelector<HTMLInputElement>("input[type=range]");
        if (slider === null) {
            throw new Error("Expected the music volume slider");
        }

        expect(slider.value).toBe("0.4");
        expect(panel.htmlRoot.textContent).toContain("40%");
        slider.value = "0.65";
        slider.dispatchEvent(new Event("input"));
        expect(music.setSoundtrackVolume).toHaveBeenCalledExactlyOnceWith(0.65);
        expect(panel.htmlRoot.textContent).toContain("65%");
    });
});
