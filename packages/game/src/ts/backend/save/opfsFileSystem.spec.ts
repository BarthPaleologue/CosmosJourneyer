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

import { afterEach, describe, expect, it, vi } from "vitest";

import { OPFSFileSystem } from "./opfsFileSystem";

describe("OPFSFileSystem", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("does not request persistence if it is already granted", async () => {
        const getDirectory = vi.fn().mockResolvedValue({});
        const persisted = vi.fn().mockResolvedValue(true);
        const persist = vi.fn();
        vi.stubGlobal("navigator", { storage: { getDirectory, persisted, persist } });

        const result = await OPFSFileSystem.CreateAsync();

        expect(result.success).toBe(true);
        expect(persisted).toHaveBeenCalledOnce();
        expect(persist).not.toHaveBeenCalled();
    });

    it.each([true, false])("initializes OPFS when the persistence request returns %s", async (granted) => {
        const getDirectory = vi.fn().mockResolvedValue({});
        const persisted = vi.fn().mockResolvedValue(false);
        const persist = vi.fn().mockResolvedValue(granted);
        vi.stubGlobal("navigator", { storage: { getDirectory, persisted, persist } });

        const result = await OPFSFileSystem.CreateAsync();

        expect(result.success).toBe(true);
        expect(persist).toHaveBeenCalledOnce();
    });

    it("initializes OPFS when requesting persistence fails", async () => {
        const getDirectory = vi.fn().mockResolvedValue({});
        const persisted = vi.fn().mockResolvedValue(false);
        const persist = vi.fn().mockRejectedValue(new Error("Persistence request failed"));
        vi.stubGlobal("navigator", { storage: { getDirectory, persisted, persist } });

        const result = await OPFSFileSystem.CreateAsync();

        expect(result.success).toBe(true);
    });
});
