import { assertUnreachable, err, ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, Result } from "@cosmos-journeyer/typescript";
import { serializeUniverseObjectId } from "@cosmos-journeyer/universe-model";
import type {
    GasPlanetModel,
    OrbitalObjectModel,
    TelluricPlanetModel,
    TelluricSatelliteModel,
    UniverseObjectId,
} from "@cosmos-journeyer/universe-model";

import type { UniverseBackend } from "@/backend/universe/universeBackend";

import type { EncyclopaediaGalactica, SpaceDiscoveryData } from "./encyclopaediaGalactica";

export class EncyclopaediaGalacticaLocal implements EncyclopaediaGalactica {
    /**
     * This maps object IDs (as JSON strings) to the data gathered about them.
     */
    private readonly spaceExplorationData = new Map<string, SpaceDiscoveryData>();

    /**
     * Because an object has already been discovered does not mean new data on it has no value.
     * This is the symbolic price of redundant data.
     */
    private readonly redundantDataPrice = 100;

    private readonly universeBackend: UniverseBackend;

    private readonly discoveryValueMultipliers = new Map<string, number>();

    constructor(universeBackend: UniverseBackend) {
        this.universeBackend = universeBackend;
    }

    /**
     * @param type Content type of the discoverable system entity.
     * @param multiplier Factor applied to its distance-based discovery value.
     */
    public registerDiscoveryValueMultiplier(type: string, multiplier: number): void {
        this.discoveryValueMultipliers.set(type, multiplier);
    }

    public async contributeDiscoveryIfNew(data: SpaceDiscoveryData): Promise<boolean> {
        const key = serializeUniverseObjectId(data.objectId);

        const previousData = this.spaceExplorationData.get(key);
        if (previousData !== undefined && previousData.discoveryTimestamp >= data.discoveryTimestamp) {
            return Promise.resolve(false); // The object was already discovered and the new data is older.
        }

        this.spaceExplorationData.set(key, data);
        return Promise.resolve(true);
    }

    public async hasObjectBeenDiscovered(objectId: UniverseObjectId): Promise<boolean> {
        return Promise.resolve(this.spaceExplorationData.has(serializeUniverseObjectId(objectId)));
    }

    private evaluateTelluricPlanetMultiplier(model: DeepReadonly<TelluricPlanetModel>): number {
        let multiplier = 1;
        if (model.clouds !== null) {
            multiplier += 1.0;
        }
        if (model.rings !== null) {
            multiplier += 1.0;
        }

        return multiplier;
    }

    private evaluateTelluricSatelliteMultiplier(model: DeepReadonly<TelluricSatelliteModel>): number {
        let multiplier = 0.5;
        if (model.clouds !== null) {
            multiplier += 1.0;
        }

        return multiplier;
    }

    private evaluateGasPlanetMultiplier(model: DeepReadonly<GasPlanetModel>): number {
        let multiplier = 1;
        if (model.rings !== null) {
            multiplier += 1.0;
        }

        return multiplier;
    }

    public async estimateDiscovery(object: UniverseObjectId): Promise<Result<number, string>> {
        if (await this.hasObjectBeenDiscovered(object)) {
            return ok(this.redundantDataPrice);
        }

        const model = this.universeBackend.getObjectModel(object);
        if (model === null) {
            return err("Object model not found for object ID");
        }

        const multiplier =
            model.type === "systemEntity"
                ? this.discoveryValueMultipliers.get(model.object.content.type)
                : this.evaluateOrbitalObjectMultiplier(model.object);
        if (multiplier === undefined) {
            return err("Object is not registered for discovery valuation");
        }

        const systemGalacticPosition = this.universeBackend.getSystemGalacticPosition(object.systemCoordinates);

        const distanceFromSolLy = Math.hypot(
            systemGalacticPosition.x,
            systemGalacticPosition.y,
            systemGalacticPosition.z,
        );

        const valueFromDistance = distanceFromSolLy * 100;

        return ok(Math.ceil(valueFromDistance * multiplier));
    }

    private evaluateOrbitalObjectMultiplier(model: DeepReadonly<OrbitalObjectModel>): number {
        switch (model.type) {
            case "star":
                return 1;
            case "neutronStar":
                return 8;
            case "blackHole":
                return 10;
            case "telluricPlanet":
                return this.evaluateTelluricPlanetMultiplier(model);
            case "telluricSatellite":
                return this.evaluateTelluricSatelliteMultiplier(model);
            case "gasPlanet":
                return this.evaluateGasPlanetMultiplier(model);
            case "mandelbulb":
            case "juliaSet":
            case "mandelbox":
            case "sierpinskiPyramid":
            case "mengerSponge":
                return 2;
            case "custom":
                return 0;
            default:
                return assertUnreachable(model);
        }
    }

    public reset(): void {
        this.spaceExplorationData.clear();
    }
}
