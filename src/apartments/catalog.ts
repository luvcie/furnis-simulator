import type { ApartmentAssets } from "../assets/types.ts";
import { blossomBlvd } from "./blossom-blvd/listing.ts";
import { blossomBlvdAssets } from "./blossom-blvd/manifest.ts";

export const apartments = [blossomBlvd] as const;

export const apartmentAssetsById = {
  [blossomBlvd.id]: blossomBlvdAssets,
} satisfies Record<(typeof apartments)[number]["id"], ApartmentAssets>;
