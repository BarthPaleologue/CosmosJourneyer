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

import { SoundState } from "@babylonjs/core/AudioV2/soundState";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { meters } from "@cosmos-journeyer/physics";
import type { Meters, Seconds } from "@cosmos-journeyer/physics";
import type { OrbitalObjectModel } from "@cosmos-journeyer/universe-model";

import type { Musics } from "@/frontend/assets/audio/musics";
import type { StarSystemView } from "@/frontend/starSystemView";

import type { ErasedSystemEntityProcessor } from "../systemEntity/systemEntityProcessor";

export type SystemEntityMusicContext = {
    distance: Meters;
};

export type SystemEntityMusicProcessor = ErasedSystemEntityProcessor<SystemEntityMusicContext, Array<keyof Musics>>;

interface SoundtrackTrack {
    readonly name: string;
    readonly state: SoundState;
    setVolume(volume: number, options?: { duration: number }): void;
    play(): void;
    stop(): void;
}

export type SoundtrackSituation = {
    nearestBody: OrbitalObjectModel["type"];
    onFoot: boolean;
    landed: boolean;
    landingRequested: boolean;
    warp: "enabled" | "disabled" | "transitioning";
    getNearbyMusic: () => ReadonlyArray<keyof Musics>;
};

/**
 * Selects tracks in priority order for the player's current situation.
 * @param situation Gameplay state and the nearby systems' soundtrack contributions.
 * @returns The eligible tracks, or an empty list for silence during a warp transition.
 */
export function selectSoundtrack(situation: Readonly<SoundtrackSituation>): ReadonlyArray<keyof Musics> {
    if (!situation.landed && situation.landingRequested) {
        return ["straussBlueDanube"];
    }
    if (situation.warp === "enabled") {
        return ["atlanteanTwilight", "infinitePerspective", "mesmerize"];
    }

    const nearbyMusic = situation.getNearbyMusic();
    if (nearbyMusic.length > 0) {
        return nearbyMusic;
    }
    if (situation.nearestBody === "blackHole") {
        return ["soaring"];
    }
    if (situation.onFoot || situation.landed) {
        return ["thatZenMoment", "deepRelaxation", "peaceOfMind", "mesmerize", "reawakening"];
    }
    if (situation.warp === "disabled") {
        return ["thatZenMoment", "deepRelaxation", "peaceOfMind"];
    }
    return [];
}

/**
 * Reads gameplay state for the soundtrack when the player's controls are available.
 * @param view Active star-system simulation.
 * @param processMusic Module-provided soundtrack contributions.
 * @returns The current situation, or null while the view cannot provide one.
 */
export function readSoundtrackSituation(
    view: StarSystemView,
    processMusic: SystemEntityMusicProcessor,
): SoundtrackSituation | null {
    if (view.isLoadingSystem()) {
        return null;
    }
    const controls = view.getActiveControls();
    if (controls === null) {
        console.warn("no controls!");
        return null;
    }

    const ship = view.getSpaceshipControls().getSpaceship();
    const warpDrive = ship.getInternals().getWarpDrive();
    let warp: SoundtrackSituation["warp"] = "transitioning";
    if (warpDrive === null || warpDrive.isDisabled()) {
        warp = "disabled";
    } else if (warpDrive.isEnabled()) {
        warp = "enabled";
    }
    const position = controls.getTransform().getAbsolutePosition();
    const system = view.getStarSystem();
    return {
        nearestBody: system.getNearestOrbitalObject(position).model.type,
        onFoot: controls === view.getCharacterControls(),
        landed: ship.isLanded(),
        landingRequested: ship.getTargetLandingPad() !== null,
        warp,
        getNearbyMusic: () => {
            for (const entity of system.getSystemEntities()) {
                const distance = meters(
                    Vector3.Distance(entity.placement.getTransform().getAbsolutePosition(), position),
                );
                const selection = processMusic(entity, { distance });
                if (selection.length > 0) {
                    return selection;
                }
            }
            return [];
        },
    };
}

export class MusicSystem {
    private currentMusic: SoundtrackTrack | null = null;

    /**
     * The number of seconds to wait before playing a new music.
     */
    private silenceSeconds = 0;

    private volume = 1;
    private readonly fadeSeconds = 3;

    private readonly getSituation: () => SoundtrackSituation | null;
    private readonly musics: Readonly<Record<keyof Musics, SoundtrackTrack>>;

    constructor(
        musics: Readonly<Record<keyof Musics, SoundtrackTrack>>,
        audioReady: Promise<unknown>,
        getSituation: () => SoundtrackSituation | null,
    ) {
        this.musics = musics;
        this.getSituation = getSituation;

        void audioReady.then(() => {
            if (this.currentMusic !== null) {
                const copy = this.currentMusic;
                this.currentMusic = null;
                this.setMusic(copy);
            }
        });
    }

    private setMusicFromSelection(musicSelection: ReadonlyArray<SoundtrackTrack>): void {
        if (this.currentMusic !== null && musicSelection.includes(this.currentMusic)) {
            return;
        }

        const selectedMusic = musicSelection[Math.floor(Math.random() * musicSelection.length)];
        if (selectedMusic === undefined) {
            return;
        }

        this.setMusic(selectedMusic);
    }

    private setMusic(newMusic: SoundtrackTrack | null): void {
        if (this.currentMusic === newMusic) {
            return;
        }

        if (this.currentMusic !== null) {
            this.currentMusic.setVolume(0, { duration: this.fadeSeconds });
            this.currentMusic = null;

            // some silence between two musics
            this.silenceSeconds = this.fadeSeconds;
            return;
        }

        if (newMusic === null) {
            return;
        }

        this.currentMusic = newMusic;
        this.currentMusic.stop();
        this.currentMusic.setVolume(0);
        this.currentMusic.play();
        this.currentMusic.setVolume(this.volume, { duration: this.fadeSeconds });
        console.log("currently playing", this.currentMusic.name);
    }

    public setSoundtrackVolume(volume: number): void {
        this.volume = volume;
        if (this.currentMusic !== null) {
            this.currentMusic.setVolume(volume);
        }
    }
    public getVolume(): number {
        return this.volume;
    }

    public update(isPaused: boolean, isInStarSystemView: boolean, isInMainMenu: boolean, deltaSeconds: Seconds): void {
        if (this.currentMusic !== null) {
            if (!isPaused && this.currentMusic.state === SoundState.Paused) {
                this.currentMusic.play();
                return;
            }

            // if the music has finished playing, set it to null
            if (!isPaused && this.currentMusic.state === SoundState.Stopped) {
                this.currentMusic = null;
                this.silenceSeconds = 30 + (Math.random() - 0.5) * 20;
            }
        }

        if (this.silenceSeconds > 0) {
            this.silenceSeconds -= deltaSeconds;
            return;
        }

        const situation = this.getSituation();
        if (situation === null) {
            return;
        }

        if (!isInStarSystemView || isInMainMenu) {
            this.setMusic(this.musics.wandering);
            return;
        }

        const tracks = selectSoundtrack(situation);
        if (tracks.length === 0) {
            this.setMusic(null);
            return;
        }
        this.setMusicFromSelection(tracks.map((key) => this.musics[key]));
    }
}
