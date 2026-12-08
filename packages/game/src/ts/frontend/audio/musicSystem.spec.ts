import { SoundState } from "@babylonjs/core/AudioV2/soundState";
import { seconds } from "@cosmos-journeyer/physics";
import { describe, expect, it, vi } from "vitest";

import { MusicSystem, selectSoundtrack } from "./musicSystem";
import type { SoundtrackSituation } from "./musicSystem";

const inFlight: SoundtrackSituation = {
    nearestBody: "star",
    onFoot: false,
    landed: false,
    landingRequested: false,
    warp: "disabled",
    getNearbyMusic: () => [],
};

describe("soundtrack selection", () => {
    it.each(["star", "blackHole"] as const)("prefers warp music near a %s", (nearestBody) => {
        expect(
            selectSoundtrack({
                ...inFlight,
                nearestBody,
                warp: "enabled",
                getNearbyMusic: () => ["equatorialComplex"],
            }),
        ).toEqual(["atlanteanTwilight", "infinitePerspective", "mesmerize"]);
    });

    it.each([{ onFoot: true }, { landed: true }])("uses the grounded playlist with %j", (mode) => {
        expect(selectSoundtrack({ ...inFlight, ...mode })).toEqual([
            "thatZenMoment",
            "deepRelaxation",
            "peaceOfMind",
            "mesmerize",
            "reawakening",
        ]);
    });

    it("uses the ordinary flight playlist outside warp", () => {
        expect(selectSoundtrack(inFlight)).toEqual(["thatZenMoment", "deepRelaxation", "peaceOfMind"]);
    });

    it("prioritizes docking over warp and local music", () => {
        expect(
            selectSoundtrack({
                ...inFlight,
                landingRequested: true,
                warp: "enabled",
                getNearbyMusic: () => ["equatorialComplex"],
            }),
        ).toEqual(["straussBlueDanube"]);
    });

    it("allows local music to take precedence over a black hole", () => {
        const nearBlackHole = { ...inFlight, nearestBody: "blackHole" } as const;
        expect(selectSoundtrack(nearBlackHole)).toEqual(["soaring"]);
        expect(selectSoundtrack({ ...nearBlackHole, getNearbyMusic: () => ["equatorialComplex"] })).toEqual([
            "equatorialComplex",
        ]);
    });
});

/**
 * @param name Label for the audio command.
 * @returns An audio track that records commands at the playback boundary.
 */
function createTrack(name: string) {
    return { name, state: SoundState.Started, play: vi.fn(), stop: vi.fn(), setVolume: vi.fn() };
}

describe("soundtrack playback", () => {
    it("retains the active track, fades it before starting another, and applies the player's volume", () => {
        const wandering = createTrack("menu");
        const docking = createTrack("docking");
        const music = new MusicSystem(
            {
                wandering,
                straussBlueDanube: docking,
                deepRelaxation: createTrack("deep relaxation"),
                atlanteanTwilight: createTrack("atlantean twilight"),
                infinitePerspective: createTrack("infinite perspective"),
                thatZenMoment: createTrack("that zen moment"),
                echoesOfTime: createTrack("echoes of time"),
                peaceOfMind: createTrack("peace of mind"),
                spacialWinds: createTrack("spacial winds"),
                mesmerize: createTrack("mesmerize"),
                reawakening: createTrack("reawakening"),
                equatorialComplex: createTrack("equatorial complex"),
                soaring: createTrack("soaring"),
            },
            Promise.resolve(),
            () => ({ ...inFlight, landingRequested: true }),
        );
        music.update(false, true, true, seconds(0));
        music.update(false, true, true, seconds(0));
        expect(wandering.play).toHaveBeenCalledOnce();
        music.setSoundtrackVolume(0.35);
        expect(wandering.setVolume).toHaveBeenLastCalledWith(0.35);

        music.update(false, true, false, seconds(0));
        expect(wandering.setVolume).toHaveBeenLastCalledWith(0, { duration: 3 });
        music.update(false, true, false, seconds(2));
        expect(docking.play).not.toHaveBeenCalled();
        music.update(false, true, false, seconds(1));
        music.update(false, true, false, seconds(0));
        expect(docking.play).toHaveBeenCalledOnce();
        expect(docking.setVolume).toHaveBeenLastCalledWith(0.35, { duration: 3 });
    });
});
