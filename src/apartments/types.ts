import type { ApartmentAssets } from "../assets/types.ts";

export interface ApartmentListing {
  readonly id: string;
  readonly address: string;
  readonly unit: string;
  readonly cover: string;
}

export interface ApartmentViewerBundle {
  readonly assets: ApartmentAssets;
  readonly markup: string;
  readonly styles: string;
  readonly runtime: string;
  readonly credits: string;
}

export function viewerBundleUrl(apartmentId: string): string {
  return `/apartments/${apartmentId}/viewer.json`;
}
