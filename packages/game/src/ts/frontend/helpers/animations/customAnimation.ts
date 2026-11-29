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

import { seconds } from "@cosmos-journeyer/physics";
import type { Seconds } from "@cosmos-journeyer/physics";

import { clamp } from "@/utils/math";

type AnimationSampler<T> = (progress: number) => T;

type Easing = (progress: number) => number;

export class CustomAnimation<T> {
    private readonly sampler: AnimationSampler<T>;

    readonly durationSeconds: Seconds;

    private elapsedSeconds = seconds(0);

    constructor(sampler: AnimationSampler<T>, durationSeconds: Seconds) {
        this.sampler = sampler;
        this.durationSeconds = durationSeconds;
    }

    static FromTo<T>(
        from: T,
        to: T,
        linearInterpolation: (from: T, to: T, progress: number) => T,
        durationSeconds: Seconds,
        options?: Partial<{
            easing: Easing;
        }>,
    ): CustomAnimation<T> {
        const easing = options?.easing;

        const sampler: AnimationSampler<T> =
            easing === undefined
                ? (progress): T => linearInterpolation(from, to, progress)
                : (progress): T => {
                      const easedProgress = easing(progress);
                      return linearInterpolation(from, to, easedProgress);
                  };

        return new CustomAnimation(sampler, durationSeconds);
    }

    update(deltaSeconds: Seconds): void {
        this.elapsedSeconds = seconds(this.elapsedSeconds + deltaSeconds);
    }

    private getCurrentProgress(): number {
        if (this.durationSeconds === 0) {
            return 1;
        }

        return clamp(this.elapsedSeconds / this.durationSeconds, 0, 1);
    }

    getCurrentValue(): T {
        return this.sampler(this.getCurrentProgress());
    }

    isFinished(): boolean {
        return this.elapsedSeconds >= this.durationSeconds;
    }

    reset(): void {
        this.elapsedSeconds = seconds(0);
    }
}
