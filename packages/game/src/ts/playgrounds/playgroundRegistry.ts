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

import type { AbstractEngine, Scene } from "@babylonjs/core";

import type { ILoadingProgressMonitor } from "@/frontend/assets/loadingProgressMonitor";

import { createJuliaSetScene } from "./anomalies/juliaSet";
import { createMandelboxScene } from "./anomalies/mandelbox";
import { createMandelbulbScene } from "./anomalies/mandelbulb";
import { createMengerSpongeScene } from "./anomalies/mengerSponge";
import { createSierpinskiScene } from "./anomalies/sierpinski";
import { createAsteroidFieldScene } from "./asteroidField";
import { createAtmosphericScatteringScene } from "./atmosphericScattering";
import { createAuroraScene } from "./aurora";
import { createAutomaticLandingScene } from "./automaticLanding";
import { createButterflyScene } from "./butterfly";
import { createCharacterDemoScene } from "./character";
import { createCryptographicSecretScene } from "./cryptographicSecret";
import { createCustomSystemScene } from "./customSystem";
import { createDarkKnightScene } from "./darkKnight";
import { createDebugAssetsScene } from "./debugAssets";
import { createDefaultScene } from "./default";
import { createFlightDemoScene } from "./flightDemo";
import { createForestScene } from "./forest";
import { createGasPlanetScene } from "./gasPlanet";
import { createGrassScene } from "./grass";
import { createGravitySystemScene } from "./gravitySystem";
import { createHyperspaceTunnelDemo } from "./hyperspaceTunnel";
import { createInteractionDemo } from "./interaction";
import { createLandingPadScene } from "./landingPad";
import { createLensFlareOcclusionScene } from "./lensFlareOcclusion";
import { createOnFootScene } from "./onFoot";
import { createOrbitalDemoScene } from "./orbitalDemo";
import { createQrScanScene } from "./qrScan";
import { createRingsScene } from "./rings";
import { createRoverScene } from "./rover";
import { createSaveLoadingPanelContentScene } from "./saveLoadingPanelContent";
import { createJupiterScene } from "./sol/jupiter";
import { createSaturnScene } from "./sol/saturn";
import { createSolScene } from "./sol/sol";
import { createSunScene } from "./sol/sun";
import { createSpaceDotsScene } from "./spaceDots";
import { createSpaceElevatorScene } from "./spaceElevator";
import { createSpaceStationScene } from "./spaceStation";
import { createSpaceStationUIScene } from "./spaceStationUI";
import { createSpaceTelescopeScene } from "./spaceTelescope";
import { createSphericalHeightFieldTerrainScene } from "./sphericalHeightFieldTerrain";
import { createSpotLightsScene } from "./spotLights";
import { createStarMapScene } from "./starMap";
import { createStarMapViewScene } from "./starMapView";
import { createStarSystemViewScene } from "./starSystemView";
import { createStationLandingScene } from "./stationLanding";
import { createBlackHoleScene } from "./stellarObjects/blackHole";
import { createNeutronStarScene } from "./stellarObjects/neutronStar";
import { CreateSwimmingScene } from "./swimming";
import { createTeapotScene } from "./teapot";
import { createTelluricPlanetScene } from "./telluricPlanet";
import { createTerrainHeightmapScene } from "./terrainHeightmap";
import { createThrusterExhaustScene } from "./thrusterExhaust";
import { createTriPlanarNormalScene } from "./triPlanarNormal";
import { createTutorialScene } from "./tutorial";
import { createXrScene } from "./xr";

export class PlaygroundRegistry {
    private readonly map = new Map<
        string,
        (engine: AbstractEngine, progressMonitor: ILoadingProgressMonitor) => Promise<Scene>
    >([
        ["orbitalDemo", createOrbitalDemoScene],
        ["tunnel", createHyperspaceTunnelDemo],
        ["automaticLanding", createAutomaticLandingScene],
        ["debugAssets", createDebugAssetsScene],
        ["spaceStation", createSpaceStationScene],
        ["spaceTelescope", createSpaceTelescopeScene],
        ["spaceStationUI", createSpaceStationUIScene],
        ["xr", createXrScene],
        ["flightDemo", createFlightDemoScene],
        ["neutronStar", createNeutronStarScene],
        ["character", createCharacterDemoScene],
        ["starMapView", createStarMapViewScene],
        ["starMap", createStarMapScene],
        ["tutorial", createTutorialScene],
        ["asteroidField", createAsteroidFieldScene],
        ["starSystemView", createStarSystemViewScene],
        ["rings", createRingsScene],
        ["sierpinski", createSierpinskiScene],
        ["mandelbox", createMandelboxScene],
        ["mandelbulb", createMandelbulbScene],
        ["juliaSet", createJuliaSetScene],
        ["mengerSponge", createMengerSpongeScene],
        ["atmosphericScattering", createAtmosphericScatteringScene],
        ["darkKnight", createDarkKnightScene],
        ["blackHole", createBlackHoleScene],
        ["gasPlanet", createGasPlanetScene],
        ["jupiter", createJupiterScene],
        ["saturn", createSaturnScene],
        ["sol", createSolScene],
        ["grass", createGrassScene],
        ["spaceDots", createSpaceDotsScene],
        ["saveLoadingPanelContent", createSaveLoadingPanelContentScene],
        ["sun", createSunScene],
        ["gravitySystem", createGravitySystemScene],
        ["interaction", createInteractionDemo],
        ["lensFlareOcclusion", createLensFlareOcclusionScene],
        ["swimming", CreateSwimmingScene],
        ["onFoot", createOnFootScene],
        ["butterfly", createButterflyScene],
        ["telluricPlanet", createTelluricPlanetScene],
        ["thrusterExhaust", createThrusterExhaustScene],
        ["landingPad", createLandingPadScene],
        ["spotLights", createSpotLightsScene],
        ["stationLanding", createStationLandingScene],
        ["spaceElevator", createSpaceElevatorScene],
        ["rover", createRoverScene],
        ["triPlanarNormal", createTriPlanarNormalScene],
        ["forest", createForestScene],
        ["sphericalHeightFieldTerrain", createSphericalHeightFieldTerrainScene],
        ["terrainHeightmap", createTerrainHeightmapScene],
        ["cryptographicSecret", createCryptographicSecretScene],
        ["customSystem", createCustomSystemScene],
        ["qrScan", createQrScanScene],
        ["teapot", createTeapotScene],
        ["aurora", createAuroraScene],
    ]);

    register(
        name: string,
        createScene: (engine: AbstractEngine, progressMonitor: ILoadingProgressMonitor) => Promise<Scene>,
    ): void {
        this.map.set(name, createScene);
    }

    get(name: string): (engine: AbstractEngine, progressMonitor: ILoadingProgressMonitor) => Promise<Scene> {
        return this.map.get(name) ?? createDefaultScene;
    }
}
