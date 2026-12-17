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

import { Matrix, Quaternion } from "@babylonjs/core/Maths/math";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { lightYears, lightYearsToMeters, seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";
import { ok } from "@cosmos-journeyer/typescript";
import type { DeepReadonly, NonEmptyArray, Result } from "@cosmos-journeyer/typescript";
import type { OrbitalObjectId, StarSystemCoordinates, StarSystemModel } from "@cosmos-journeyer/universe-model";

import type { SystemEntityModel } from "@/backend/systemEntity/systemEntityModel";
import type { StarSystemContentModel, UniverseBackend } from "@/backend/universe/universeBackend";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";
import type { ModuleAssets } from "@/frontend/assets/moduleAssets";
import type { RenderingAssets } from "@/frontend/assets/renderingAssets";
import { wrapVector3 } from "@/frontend/helpers/algebra";
import { ensureRotationQuaternion } from "@/frontend/helpers/transform";
import type { WarpInfluence } from "@/frontend/spaceship/components/warpInfluence";
import { SystemTarget } from "@/frontend/universe/systemTarget";

import type { RingVolume } from "@/utils/ringVolume";

import { Settings } from "@/settings";

import type { DepthRendererManager } from "../helpers/depthRendererManager";
import { FloatingOriginSystem } from "../helpers/floatingOriginSystem";
import { toKeplerian } from "../helpers/orbitalObject";
import { StellarLightSystem } from "../helpers/stellarLightSystem";
import type { SystemEntity } from "../systemEntity/systemEntity";
import type { SystemEntityLoadContext, SystemEntityLoader } from "../systemEntity/systemEntityLoader";
import type { SystemEntityProcessors, SystemEntityUpdateContext } from "../systemEntity/systemEntityProcessors";
import type { CelestialBody, OrbitalObject, Planet, StellarObject } from "./architecture/orbitalObject";
import { GravitySystem } from "./gravitySystem";
import { KeplerianOrbitalSimulation } from "./keplerianOrbitalSimulation";
import type { KeplerianObject, OrbitalTransform } from "./keplerianOrbitalSimulation";
import { getMostInfluentialObject, getNavigationReferenceFrame } from "./orbitalReference";
import type { GasPlanet } from "./planets/gasPlanet/gasPlanet";
import { TelluricPlanet } from "./planets/telluricPlanet/telluricPlanet";
import { ScatteringSystem } from "./planets/telluricPlanet/terrain/chunks/scatteringSystem";
import type { ITerrainSystem } from "./planets/telluricPlanet/terrain/system/terrainSystem";
import { StarFieldBox } from "./starFieldBox";
import type { StarSystemLoader, StarSystemLoaderOutput } from "./starSystemLoader";
import type { LandableFacility, SystemObject } from "./systemObject";
import { createSystemView } from "./systemView";
import type { SystemView } from "./systemView";

/**
 * The controller of the star system manages all resources specific to a single star system.
 * Changing star system means destroying and creating a new controller.
 */
export class StarSystemController {
    readonly scene: Scene;

    readonly starFieldBox: StarFieldBox;

    private readonly referencePlaneRotation = Matrix.Identity();

    private readonly referenceAnchorPosition = Vector3.Zero();

    /**
     * The model of the star system that describes it and generates the randomness
     */
    readonly model: DeepReadonly<StarSystemModel>;

    private readonly stellarObjects: Readonly<NonEmptyArray<StellarObject>>;

    private readonly planets: ReadonlyArray<Planet>;

    private readonly satellites: ReadonlyArray<TelluricPlanet>;

    private readonly systemEntityProcessors: SystemEntityProcessors;

    private readonly systemEntities: ReadonlyArray<SystemEntity>;
    private readonly systemView: SystemView;

    private readonly orbitalSimulation: KeplerianOrbitalSimulation;

    /**
     * The list of all system targets in the system
     */
    private readonly systemTargets: Array<SystemTarget> = [];

    private elapsedSeconds = seconds(0);

    private readonly orbitalSimulationTimeMultiplier = 1;

    private readonly assets: RenderingAssets;

    readonly gravitySystem: GravitySystem;
    private readonly floatingOriginSystem: FloatingOriginSystem;
    readonly stellarLightSystem: StellarLightSystem;

    private readonly scatteringSystem: ScatteringSystem;

    /**
     * Creates a new star system controller from a given model and scene
     * Note that the star system is not loaded until the load method is called
     * @param contentModel The orbital and entity models of the star system.
     * @param orbitalObjects - The ordered orbital models to add, with each parent before its children.
     * @param systemEntities - The loaded entity instances owned by this star system.
     * @param orbitalSimulation - The simulation that supplies current orbital transforms.
     * @param assets - The loaded assets used to create the star system’s visual objects.
     * @param scene The scene in which the star system will be rendered
     * @param systemEntityProcessors Behaviors registered by modules for entity instances.
     */
    private constructor(
        contentModel: DeepReadonly<StarSystemContentModel>,
        orbitalObjects: Readonly<StarSystemLoaderOutput>,
        systemEntities: ReadonlyArray<SystemEntity>,
        orbitalSimulation: KeplerianOrbitalSimulation,
        assets: RenderingAssets,
        scene: Scene,
        systemEntityProcessors: SystemEntityProcessors,
    ) {
        this.systemEntityProcessors = systemEntityProcessors;
        this.scene = scene;
        this.starFieldBox = new StarFieldBox(assets.textures.environment.milkyWay, 1000e3, scene);
        this.model = contentModel.system;

        this.assets = assets;

        this.stellarObjects = orbitalObjects.stellarObjects;
        this.planets = orbitalObjects.planets;
        this.satellites = orbitalObjects.satellites;

        this.systemEntities = systemEntities;
        this.systemView = createSystemView(contentModel, [
            ...this.systemEntities.map((entity) => [entity.model.id, entity.placement.getTransform()] as const),
            ...this.getOrbitalObjects().map((object) => [object.model.id, object.getTransform()] as const),
        ]);

        this.gravitySystem = new GravitySystem(this.scene);
        this.floatingOriginSystem = new FloatingOriginSystem(this.scene, Settings.FLOATING_ORIGIN_THRESHOLD);
        this.stellarLightSystem = new StellarLightSystem(this.scene);
        this.scatteringSystem = new ScatteringSystem(this.assets.objects, this.stellarLightSystem, this.scene);

        this.orbitalSimulation = orbitalSimulation;

        for (const stellarObject of this.stellarObjects) {
            if (stellarObject.type === "blackHole") {
                const accretionDisk = stellarObject.accretionDisk;
                if (accretionDisk !== null) {
                    this.stellarLightSystem.registerStellarObject(
                        stellarObject.getTransform(),
                        accretionDisk.getEmissiveColor(),
                        stellarObject.model.accretionDiskRadius,
                    );
                }
            } else {
                this.stellarLightSystem.registerStellarObject(
                    stellarObject.getTransform(),
                    stellarObject.getEmissiveColor(),
                    stellarObject.getBoundingRadius(),
                );
            }
        }
    }

    public static async CreateAsync(
        model: DeepReadonly<StarSystemModel>,
        loader: StarSystemLoader,
        entityModels: ReadonlyArray<DeepReadonly<SystemEntityModel>>,
        entityLoader: SystemEntityLoader,
        terrainSystem: ITerrainSystem,
        assets: RenderingAssets,
        moduleAssets: ModuleAssets,
        depthRendererManager: DepthRendererManager,
        scene: Scene,
        progressMonitor: ILoadingProgressMonitor,
        systemEntityProcessors: SystemEntityProcessors,
    ): Promise<Result<StarSystemController, Error>> {
        const result = await loader.load(model, assets, scene, progressMonitor);
        const orbitalObjects = [...result.stellarObjects, ...result.planets, ...result.satellites];

        const orbitalSimulation = new KeplerianOrbitalSimulation([]);
        orbitalSimulation.addObjects(orbitalObjects.map(toKeplerian));

        const entityLoaderContext: SystemEntityLoadContext = {
            scene,
            assets,
            moduleAssets,
            depthRendererManager,
            terrainSystem,
            orbitalObjects,
            orbitalSimulation,
        };
        const systemEntitiesResult = await entityLoader.load(entityModels, entityLoaderContext);
        if (!systemEntitiesResult.success) {
            return systemEntitiesResult;
        }

        const contentModel: DeepReadonly<StarSystemContentModel> = { system: model, entities: entityModels };

        return ok(
            new StarSystemController(
                contentModel,
                result,
                systemEntitiesResult.value,
                orbitalSimulation,
                assets,
                scene,
                systemEntityProcessors,
            ),
        );
    }

    /**
     * Returns the orbital object nearest to the supplied world-space position.
     * @param position The position from which we want to find the nearest orbital object
     * @returns The nearest orbital object, or undefined when the system is empty.
     */
    public getNearestOrbitalObject(position: Vector3): OrbitalObject {
        const orbitalObjects = this.getOrbitalObjects();

        let nearest: OrbitalObject = this.stellarObjects[0];
        let smallerDistance = Number.POSITIVE_INFINITY;
        for (const body of orbitalObjects) {
            const distance =
                body.getTransform().getAbsolutePosition().subtract(position).length() - body.getBoundingRadius();
            if (distance < smallerDistance) {
                nearest = body;
                smallerDistance = distance;
            }
        }

        return nearest;
    }

    /**
     * Returns all planets, moons, and other solid bodies in the current star system.
     * @returns The celestial bodies in the current system.
     */
    public getCelestialBodies(): ReadonlyArray<CelestialBody> {
        return [...this.getStellarObjects(), ...this.getPlanetaryMassObjects()];
    }

    /**
     * Returns all stars and compact stellar remnants in the current star system.
     * @returns The stellar objects in the current system.
     */
    public getStellarObjects(): Readonly<NonEmptyArray<StellarObject>> {
        return this.stellarObjects;
    }

    /**
     * Returns every object advanced by the orbital simulation.
     * @returns The orbital objects in the current system.
     */
    public getOrbitalObjects(): ReadonlyArray<OrbitalObject> {
        return this.getCelestialBodies();
    }

    /** @returns The objects registered in the orbital simulation. */
    public getKeplerianObjects(): Iterable<KeplerianObject> {
        return this.orbitalSimulation.getObjects();
    }

    /**
     * Returns the planets in the system, excluding their satellites.
     * @returns The planets in the current system.
     */
    public getPlanets(): ReadonlyArray<Planet> {
        return this.planets;
    }

    public getTelluricPlanets(): ReadonlyArray<TelluricPlanet> {
        return this.getPlanets().filter((planet) => planet instanceof TelluricPlanet);
    }

    public getGasPlanets(): ReadonlyArray<GasPlanet> {
        return this.getPlanets().filter((planet) => planet.type === "gasPlanet");
    }

    /**
     * Returns planets first, followed by their satellites.
     * @returns Planets followed by their satellites.
     */
    public getPlanetaryMassObjects(): ReadonlyArray<Planet> {
        return [...this.getPlanets(), ...this.satellites];
    }

    /** @returns Orbital objects and entity geometry that can anchor saved coordinates. */
    public getSystemObjects(): Array<SystemObject> {
        const objects: Array<SystemObject> = this.getOrbitalObjects().map((object) => ({
            id: object.model.id,
            name: object.model.name,
            getTransform: () => object.getTransform(),
            getBoundingRadius: () => object.getBoundingRadius(),
        }));
        for (const entity of this.systemEntities) {
            const geometry = this.systemEntityProcessors.spatialGeometry.dispatch(entity);
            if (geometry === null) {
                continue;
            }
            objects.push({
                id: entity.model.id,
                name: entity.model.name,
                getTransform: () => geometry.getTransform(),
                getBoundingRadius: () => geometry.getBoundingRadius(),
            });
        }
        return objects;
    }

    /**
     * @param id Identifier within this system.
     * @returns The matching orbital object or entity with registered spatial geometry.
     */
    public getSystemObjectById(id: string): SystemObject | undefined {
        return this.getSystemObjects().find((object) => object.id === id);
    }

    /**
     * @param position World position of the observer.
     * @returns The object with the nearest bounding surface.
     */
    public getNearestSystemObject(position: Vector3): SystemObject {
        const objects = this.getSystemObjects();
        return objects.reduce((nearest, object) => {
            const distance =
                Vector3.Distance(position, object.getTransform().getAbsolutePosition()) - object.getBoundingRadius();
            const nearestDistance =
                Vector3.Distance(position, nearest.getTransform().getAbsolutePosition()) - nearest.getBoundingRadius();
            return distance < nearestDistance ? object : nearest;
        });
    }

    /** @returns Module entities with geometry and landing pads. */
    public getLandableFacilities(): Array<LandableFacility> {
        const facilities: Array<LandableFacility> = [];
        for (const entity of this.systemEntities) {
            const provider = this.systemEntityProcessors.landingPadProviders.dispatch(entity);
            if (provider === null) {
                continue;
            }
            const geometry = this.systemEntityProcessors.spatialGeometry.dispatch(entity);
            if (geometry === null) {
                continue;
            }
            facilities.push({
                id: entity.model.id,
                name: entity.model.name,
                getTransform: () => geometry.getTransform(),
                getBoundingRadius: () => geometry.getBoundingRadius(),
                getLandingPadProvider: () => provider,
            });
        }
        return facilities;
    }

    /**
     * @param id Identifier within this system.
     * @returns The module entity with registered geometry and landing pads.
     */
    public getLandableFacilityById(id: string): LandableFacility | undefined {
        return this.getLandableFacilities().find((facility) => facility.id === id);
    }

    public getSystemEntities(): ReadonlyArray<SystemEntity> {
        return this.systemEntities;
    }

    /**
     * Collects spatial warp-influence volumes contributed by loaded system entities.
     * @returns Warp influences in entity order.
     */
    public getWarpInfluences(): Array<WarpInfluence> {
        return this.systemEntities.flatMap((entity) => this.systemEntityProcessors.warpInfluences.dispatch(entity));
    }

    /**
     * Collects ring volumes contributed by system entities placed in the given body's frame.
     * @param bodyId Identifier of the parent orbital body.
     * @returns Ring volumes owned by entities attached to that body.
     */
    public getRingVolumesForBody(bodyId: string): Array<RingVolume> {
        return this.systemEntities
            .filter((entity) => entity.model.placement.type === "inFrame" && entity.model.placement.parentId === bodyId)
            .flatMap((entity) => this.systemEntityProcessors.ringVolumes.dispatch(entity));
    }

    /**
     * Returns the celestial body nearest to the supplied world-space position.
     * @param position - World-space position of the orbital object.
     * @returns The nearest celestial body, or undefined when the system has none.
     */
    public getNearestCelestialBody(position: Vector3): CelestialBody {
        const celestialBodies = this.getCelestialBodies();
        let nearest: CelestialBody = this.stellarObjects[0];
        let smallerDistance = Number.POSITIVE_INFINITY;
        for (const body of celestialBodies) {
            const distance = body.getTransform().getAbsolutePosition().subtract(position).length() - body.getRadius();
            if (distance < smallerDistance) {
                nearest = body;
                smallerDistance = distance;
            }
        }

        return nearest;
    }

    private applyRelativeOrbitalTransform(
        transform: TransformNode,
        relativeTransform: OrbitalTransform,
        referenceAnchorPosition: Vector3,
        referenceAnchorOrientation: Quaternion,
    ): void {
        relativeTransform.position.applyRotationQuaternionToRef(referenceAnchorOrientation, transform.position);
        transform.position.addInPlace(referenceAnchorPosition);

        const rotation = ensureRotationQuaternion(transform);
        referenceAnchorOrientation.multiplyToRef(relativeTransform.orientation, rotation);
        transform.computeWorldMatrix(true);
    }

    /**
     * Inits the post processes and moves the system forward in time to the current time (it is additive)
     * Uses updateOrbitalSimulation to avoid feeding large deltaSeconds to ship systems.
     * @param nbWarmUpUpdates Number of additional small updates to stabilize the simulation
     * @param timestampSeconds The timestamp to which we want to advance the simulation (in seconds)
     */
    public initPositions(nbWarmUpUpdates: number, timestampSeconds: Seconds): void {
        const referenceObject = toKeplerian(this.stellarObjects[0]);
        this.updateOrbitalSimulation(referenceObject, timestampSeconds);

        // Perform warm-up updates with small time steps
        for (let i = 0; i < nbWarmUpUpdates; i++) {
            this.updateOrbitalSimulation(referenceObject, seconds(1));
        }
    }

    /**
     * Updates only the orbital simulation forward in time.
     * The scene objects are moved relative to the reference object that stays in place for stability reasons.
     * @param referenceObject The object that will be kept in place while the others are moved around it
     * @param deltaSeconds The time elapsed since the last update
     */
    private updateOrbitalSimulation(referenceObject: KeplerianObject, deltaSeconds: Seconds): void {
        this.elapsedSeconds = seconds(this.elapsedSeconds + deltaSeconds);

        this.referenceAnchorPosition.copyFrom(referenceObject.getTransform().position);

        const referenceAnchorOrientation =
            referenceObject.getTransform().rotationQuaternion?.clone() ?? Quaternion.Identity();

        this.orbitalSimulation.update(this.elapsedSeconds);

        const referenceTransform = this.orbitalSimulation.getTransform(referenceObject.id);
        if (referenceTransform === undefined) {
            console.warn(`Could not compute orbital transform for ${referenceObject.id}`);
            return;
        }

        const relativeTransformFrame = getNavigationReferenceFrame(referenceObject.spin.siderealPeriod);
        const localFrameOrientation =
            relativeTransformFrame === "reference"
                ? referenceAnchorOrientation.multiply(referenceTransform.orientation.conjugate())
                : Quaternion.FromRotationMatrix(this.referencePlaneRotation);
        localFrameOrientation.toRotationMatrix(this.referencePlaneRotation);

        this.starFieldBox.setRotationMatrix(this.referencePlaneRotation.transpose());

        for (const object of this.orbitalSimulation.getObjects()) {
            const relativeTransform = this.orbitalSimulation.getRelativeTransform(
                object.id,
                referenceObject.id,
                relativeTransformFrame,
            );
            if (relativeTransform === undefined) {
                console.warn(`Could not compute orbital transform for ${object.id}`);
                continue;
            }

            this.applyRelativeOrbitalTransform(
                object.getTransform(),
                relativeTransform,
                this.referenceAnchorPosition,
                relativeTransformFrame === "reference" ? referenceAnchorOrientation : localFrameOrientation,
            );
        }
    }

    /**
     * Updates the system and all its orbital objects forward in time by the given delta time.
     * The nearest object is kept in place and the other objects are updated accordingly.
     * @param deltaSeconds The time elapsed since the last update
     * @param terrainSystem The system used to update the LOD of the telluric planets
     */
    public update(deltaSeconds: Seconds, terrainSystem: ITerrainSystem): void {
        const camera = this.scene.activeCamera;
        if (camera === null) {
            console.warn("No camera!");
            return;
        }

        const cameraPosition = camera.globalPosition;

        const referenceObject = getMostInfluentialObject(this.orbitalSimulation.getObjects(), cameraPosition);
        if (referenceObject === undefined) {
            return;
        }
        this.updateOrbitalSimulation(referenceObject, seconds(deltaSeconds * this.orbitalSimulationTimeMultiplier));

        for (const systemTarget of this.systemTargets) {
            systemTarget.updatePosition(this.referencePlaneRotation, this.referenceAnchorPosition);
        }

        const entityContext: SystemEntityUpdateContext = {
            camera,
            observerPosition: cameraPosition,
            deltaSeconds,
            system: this.systemView,
        };
        this.systemEntityProcessors.updateEntities(this.getSystemEntities(), entityContext);

        // Update planet LOD and culling
        for (const object of this.getPlanetaryMassObjects()) {
            object.computeCulling(camera);
            if (object.type === "telluricPlanet" || object.type === "telluricSatellite") {
                object.updateLOD(camera, terrainSystem, this.scatteringSystem);
            }
        }

        const gravitySources = this.getCelestialBodies().map((body) => ({
            mass: body.model.mass,
            radius: body.getBoundingRadius(),
            position: body.getTransform().getAbsolutePosition(),
        }));
        for (const entity of this.systemEntities) {
            const source = this.systemEntityProcessors.gravitySources.dispatch(entity);
            if (source !== null) {
                gravitySources.push(source);
            }
        }
        this.gravitySystem.update(gravitySources);

        this.floatingOriginSystem.update(cameraPosition);

        this.updateShaders(deltaSeconds);
    }

    /**
     * Updates the material shaders of all the bodies in the system with the given delta time
     * @param deltaSeconds The time elapsed in seconds since the last update
     */
    private updateShaders(deltaSeconds: Seconds): void {
        const camera = this.scene.activeCamera;
        if (camera === null) {
            console.warn("No camera!");
            return;
        }

        camera.getViewMatrix(true);
        const cameraPosition = camera.globalPosition;

        this.stellarLightSystem.update(camera, this.getNearestCelestialBody(cameraPosition));
        const lightSources = this.stellarLightSystem.getLights();
        for (const planet of this.getGasPlanets()) {
            planet.updateMaterial(lightSources, deltaSeconds);
        }

        const stars = this.getStellarObjects().filter((object) => object.type === "star");
        for (const star of stars) {
            star.updateMaterial(deltaSeconds);
        }
    }

    addSystemTarget(targetCoordinates: StarSystemCoordinates, universeBackend: UniverseBackend): SystemTarget | null {
        const currentSystemUniversePosition = wrapVector3(
            universeBackend.getSystemGalacticPosition(this.model.coordinates),
        );
        const targetSystemUniversePosition = wrapVector3(universeBackend.getSystemGalacticPosition(targetCoordinates));

        const distanceLy = lightYears(Vector3.Distance(currentSystemUniversePosition, targetSystemUniversePosition));
        const distance = lightYearsToMeters(distanceLy);

        const direction = targetSystemUniversePosition.subtract(currentSystemUniversePosition).normalize();

        const systemContentModel = universeBackend.getSystemContentModelAt(targetCoordinates);
        if (systemContentModel === null) {
            return null;
        }
        const placeholderTransform = new SystemTarget(systemContentModel.system, direction.scale(distance), this.scene);
        placeholderTransform.updatePosition(this.referencePlaneRotation, this.referenceAnchorPosition);

        this.systemTargets.push(placeholderTransform);

        return placeholderTransform;
    }

    getSystemTargets(): Array<SystemTarget> {
        return this.systemTargets;
    }

    public getReferencePlaneRotation(): Matrix {
        return this.referencePlaneRotation;
    }

    public getOrbitalObjectById(id: OrbitalObjectId): OrbitalObject | undefined {
        return this.getOrbitalObjects().find((object) => object.model.id === id);
    }

    /**
     * Disposes all the bodies in the system
     */
    public dispose(): void {
        this.scatteringSystem.dispose();

        this.stellarLightSystem.dispose();

        const pools = this.assets.textures.pools;

        for (const systemEntity of this.systemEntities) {
            systemEntity.content.dispose();
            systemEntity.placement.getTransform().dispose();
        }

        this.satellites.forEach((satellite) => {
            satellite.dispose(pools.ringsPatternLut, pools.cloudsLut);
        });
        this.planets.forEach((planet) => {
            planet.dispose(pools.ringsPatternLut, pools.cloudsLut);
        });
        this.stellarObjects.forEach((stellarObject) => {
            stellarObject.dispose(pools.ringsPatternLut);
        });

        this.systemTargets.forEach((target) => {
            target.dispose();
        });
        this.systemTargets.length = 0;

        this.starFieldBox.dispose();
    }
}
