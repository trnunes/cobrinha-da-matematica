import type { DeviceKind } from "../types";

/**
 * Phones benefit from a wider view of nearby food and threats. The value keeps
 * the 100 px phone answer-orbs comfortably touchable at roughly 85 px onscreen.
 */
export function gameplayCameraZoom(device: DeviceKind): number {
  return device === "phone" ? 0.85 : 1;
}
