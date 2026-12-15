import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isReleaseOldEnough } from "./releaseAge.js";

const now = Date.parse("2026-11-07T12:00:00.000Z");
const oneHour = 60 * 60 * 1_000;

const version = "1.12.0";

/**
 * Stubs a GitHub Releases API response for update-age tests.
 * @param publishedAt - GitHub's actual publication timestamp.
 * @param draft - Whether GitHub reports the release as a draft.
 * @returns The mocked fetch function.
 */
function stubGitHubRelease(publishedAt: unknown, draft: boolean) {
    const makeResponse = () => new Response(JSON.stringify({ published_at: publishedAt, draft }));
    const fetchMock = vi.fn<typeof fetch>(async () => await Promise.resolve(makeResponse()));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

describe("isReleaseOldEnough", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(now);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("accepts a release once it is at least 24 hours old", async () => {
        const fetchMock = stubGitHubRelease(new Date(now - 24 * oneHour).toISOString(), false);

        expect(await isReleaseOldEnough(version)).toBe(true);
        expect(fetchMock.mock.calls.at(0)?.[0]).toBe(
            "https://api.github.com/repos/BarthPaleologue/CosmosJourneyer/releases/tags/v1.12.0",
        );
        expect(fetchMock.mock.calls.at(0)?.[1]?.signal).toBeInstanceOf(AbortSignal);
    });

    it("rejects a fresh release, then accepts it on a later check", async () => {
        const fetchMock = stubGitHubRelease(new Date(now - 23 * oneHour).toISOString(), false);

        expect(await isReleaseOldEnough(version)).toBe(false);
        vi.setSystemTime(now + oneHour);
        expect(await isReleaseOldEnough(version)).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("fails closed when GitHub returns an error", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not found", { status: 404 })));

        expect(await isReleaseOldEnough(version)).toBe(false);
    });

    it("fails closed when the GitHub API is unavailable", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")));

        expect(await isReleaseOldEnough(version)).toBe(false);
    });

    it("rejects missing or invalid publication metadata", async () => {
        stubGitHubRelease(null, false);
        expect(await isReleaseOldEnough(version)).toBe(false);

        stubGitHubRelease("not a date", false);
        expect(await isReleaseOldEnough(version)).toBe(false);

        stubGitHubRelease(new Date(now - 30 * oneHour).toISOString(), true);
        expect(await isReleaseOldEnough(version)).toBe(false);

        stubGitHubRelease(new Date(now + oneHour).toISOString(), false);
        expect(await isReleaseOldEnough(version)).toBe(false);
    });
});
