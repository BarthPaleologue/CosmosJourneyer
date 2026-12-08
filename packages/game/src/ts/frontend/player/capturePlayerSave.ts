import type { Save } from "@/backend/save/saveFileData";
import type { RelativeCoordinates, UniverseCoordinates } from "@/backend/save/universeCoordinates";

import { Player } from "./player";

/**
 * Snapshots gameplay state before the asynchronous capture of the save thumbnail.
 * @param player Player to serialize.
 * @param shipId Identifier of the currently piloted ship.
 * @param position Ship position relative to a system object.
 * @param stationId Owning station when the ship is docked.
 * @param captureThumbnail Optional thumbnail capture performed after taking the snapshot.
 * @returns Save describing the player and ship at the same instant.
 */
export async function capturePlayerSave(
    player: Player,
    shipId: string,
    position: Readonly<RelativeCoordinates>,
    stationId: string | null,
    captureThumbnail: () => Promise<string | undefined>,
): Promise<Save> {
    const shipLocation: UniverseCoordinates =
        stationId === null
            ? structuredClone(position)
            : {
                  type: "atStation",
                  universeObjectId: {
                      systemCoordinates: { ...position.universeObjectId.systemCoordinates },
                      idInSystem: stationId,
                  },
              };

    const save: Save = {
        uuid: crypto.randomUUID(),
        timestamp: Date.now(),
        player: Player.Serialize(player),
        playerLocation: { type: "inSpaceship", shipId },
        shipLocations: { [shipId]: shipLocation },
    };

    const thumbnail = await captureThumbnail();
    if (thumbnail !== undefined) {
        save.thumbnail = thumbnail;
    }
    return save;
}
