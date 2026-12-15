import type { StellarType } from "@cosmos-journeyer/physics";

import type { HasBoundingSphere } from "../universe/architecture/hasBoundingSphere";
import type { Transformable } from "../universe/architecture/transformable";
import type { ElectromagneticSpectrum } from "./spectrum";

export const TargetType = {
    BLACK_HOLE: "blackHole",
    CUSTOM: "custom",
    ANOMALY: "anomaly",
    GAS_PLANET: "gasPlanet",
    NEUTRON_STAR: "neutronStar",
    STAR_SYSTEM: "starSystem",
    STAR: "star",
    SPACESHIP: "spaceship",
    TELLURIC_PLANET: "telluricPlanet",
    TELLURIC_SATELLITE: "telluricSatellite",
    VEHICLE: "vehicle",
} as const;

export type TargetType = (typeof TargetType)[keyof typeof TargetType];

interface TargetBase extends Transformable, HasBoundingSphere {
    readonly properName?: string;
    /** Isotropic electromagnetic emission, when the target emits more than its reflected light. */
    readonly spectrum?: ElectromagneticSpectrum;
}

type StarTarget = TargetBase & {
    readonly type: typeof TargetType.STAR;
    readonly stellarType: StellarType;
};

type TelluricSatelliteTarget = TargetBase & {
    readonly type: typeof TargetType.TELLURIC_SATELLITE;
    readonly orbitSemiMajorAxis: number;
};

type OtherTarget = TargetBase & {
    readonly type: Exclude<TargetType, typeof TargetType.STAR | typeof TargetType.TELLURIC_SATELLITE>;
};

export type Target = StarTarget | TelluricSatelliteTarget | OtherTarget;
