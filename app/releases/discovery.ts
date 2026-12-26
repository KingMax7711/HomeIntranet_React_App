import type { Change, ReleaseContent } from "./catalog";

export type DiscoveryStep = Change & { discovery: NonNullable<Change["discovery"]> };

export function discoverySteps(release: ReleaseContent | undefined) {
    return release?.changes.filter((change): change is DiscoveryStep => !!change.discovery) ?? [];
}

export function swipeDirection(dx: number, dy: number) {
    if (Math.abs(dx) <= 55 || Math.abs(dx) <= Math.abs(dy)) return 0;
    return dx < 0 ? 1 : -1;
}

export function shoppingSample(remaining: boolean) {
    const items = ["☐ 2 × Bananes", "☐ 1 × Lait demi-écrémé"];
    if (!remaining) items.push("☑ 1 × Pain de mie");
    return items.join("\n");
}
