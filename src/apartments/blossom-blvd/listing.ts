import type { ApartmentListing } from "../types.ts";
import { cover } from "./manifest.ts";

export const blossomBlvd = {
  id: "blossom-blvd",
  address: "2016 Blossom Blvd",
  unit: "Residence 1.2 B",
  cover,
} as const satisfies ApartmentListing;
