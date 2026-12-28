import { selectReleases, type Release } from "./catalog";

import { release1_2_0 } from "./1.2.0";
import { release1_1_3 } from "./1.1.3";
import { release1_1_1 } from "./1.1.1";
import { release1_1_0 } from "./1.1.0";
import { release1_0_1 } from "./1.0.1";
import { release1_0_0 } from "./1.0.0";

// Les dates des versions antérieures à la 1.2.0 viennent des tags du frontend.
export const published: readonly Release[] = [
    release1_2_0, release1_1_3, release1_1_1, release1_1_0, release1_0_1, release1_0_0,
];

export function releaseNotes(apiVersion: unknown) {
    return selectReleases(published, apiVersion);
}
