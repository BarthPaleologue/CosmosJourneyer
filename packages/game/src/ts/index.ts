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

import { getLatestSaveFromBackend } from "@/backend/save/saveHelpers";

import { SoundPlayerMock } from "@/frontend/audio/soundPlayer";
import { CosmosJourneyer } from "@/frontend/cosmosJourneyer";
import { alertModal } from "@/frontend/ui/dialogModal";

import { addToWindow } from "@/utils/addToWindow";
import { decodeBase64 } from "@/utils/base64";
import { jsonSafeParse } from "@/utils/json";

import { I18n } from "@/i18n";

import { safeParseSave } from "./backend/save/saveFileData";
import { ConsoleDumper } from "./utils/consoleDumper";
import { CrashReporter } from "./utils/crashReporter";

const consoleDumper = new ConsoleDumper();
const i18n = await I18n.New();
const t = i18n.getT();
const crashReporter = new CrashReporter(consoleDumper, t);
const soundPlayerMock = new SoundPlayerMock();

try {
    await startCosmosJourneyer();
} catch (error: unknown) {
    await crashReporter.reportCrash({ type: "startup", value: error });
}

/**
 * Starts in new-game mode.
 * @param engine - Game instance.
 */
async function simpleInit(engine: CosmosJourneyer): Promise<void> {
    await engine.init(false);
}

/**
 * Invalid shared saves fall back to a new game.
 * @param engine - Game instance.
 * @param saveString - Base64-encoded JSON save.
 */
async function initWithSaveString(engine: CosmosJourneyer, saveString: string): Promise<void> {
    const jsonString = decodeBase64(saveString);
    const json = jsonSafeParse(jsonString);
    if (json === null) {
        console.error(jsonString);
        await alertModal("Error, this save file is not a valid json.", soundPlayerMock, t);
        await simpleInit(engine);
        return;
    }

    const result = safeParseSave(json);
    if (!result.success) {
        await alertModal("Error, this save file is invalid. See the console for more details.", soundPlayerMock, t);
        await simpleInit(engine);
        return;
    }

    await engine.loadSave(result.value);
    engine.starSystemView.setUIEnabled(true);
}

/** Prefers a URL save, then the latest saved game when requested, otherwise starts a new game. */
async function startCosmosJourneyer(): Promise<void> {
    const engineResult = await CosmosJourneyer.New(i18n);
    if (!engineResult.success) {
        await alertModal(engineResult.error.message, new SoundPlayerMock(), t);
        return;
    }

    const engine = engineResult.value;
    addToWindow("CosmosJourneyer", engine);

    const urlParams = new URLSearchParams(window.location.search);

    const saveString = urlParams.get("save");
    if (saveString !== null) {
        await initWithSaveString(engine, saveString);
        return;
    }

    if (urlParams.has("continue")) {
        const latestSave = await getLatestSaveFromBackend(engine.backend.save);
        if (latestSave !== null) {
            await engine.loadSave(latestSave);
            engine.starSystemView.setUIEnabled(true);
            return;
        }
    }

    await simpleInit(engine);
}
