import { z } from "zod";

const minimumReleaseAgeMs = 24 * 60 * 60 * 1_000;
const githubApiTimeoutMs = 10_000;
const githubReleaseApiUrl = "https://api.github.com/repos/BarthPaleologue/CosmosJourneyer/releases/tags/";

const githubReleaseSchema = z.looseObject({
    published_at: z.string(),
    draft: z.literal(false),
});

/**
 * Checks whether a GitHub release has been public for at least 24 hours.
 * @param version - The version reported by the updater.
 * @returns Whether GitHub confirms the release is old enough.
 */
export async function isReleaseOldEnough(version: string): Promise<boolean> {
    try {
        const response = await fetch(`${githubReleaseApiUrl}v${encodeURIComponent(version)}`, {
            headers: {
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            signal: AbortSignal.timeout(githubApiTimeoutMs),
        });
        if (!response.ok) {
            console.warn(`Could not verify desktop release ${version}: GitHub returned HTTP ${response.status}.`);
            return false;
        }

        const parsedRelease = githubReleaseSchema.safeParse(await response.json());
        if (!parsedRelease.success) {
            console.warn(`Could not verify the publication date of desktop release ${version}.`);
            return false;
        }

        const publishedAt = Date.parse(parsedRelease.data.published_at);
        return Number.isFinite(publishedAt) && Date.now() - publishedAt >= minimumReleaseAgeMs;
    } catch (error) {
        console.warn(`Could not verify desktop release ${version} with GitHub.`, error);
        return false;
    }
}
