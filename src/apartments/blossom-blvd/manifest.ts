import type { ApartmentAssets, AssetPack } from "../../assets/types.ts";

const assetDirectory = "/apartments/blossom-blvd/assets";
export const cover = `${assetDirectory}/images/image-ffc2d78b1da170a992e7.webp`;

export const assetPacks = [
  {
    url: `${assetDirectory}/packs/room-a00de607ea6441a96836.bin`,
    size: 4392828,
    entries: [
      { name: "Visitor.gz", type: "application/gzip", start: 0, length: 3856054 },
      { name: "Leaves.webp", type: "image/webp", start: 3856054, length: 536774 },
    ],
  },
  {
    url: `${assetDirectory}/packs/room-884ee1f2cc4e17cf1e76.bin`,
    size: 4314079,
    entries: [
      { name: "Skyline.png", type: "image/png", start: 0, length: 2636420 },
      { name: "Crown.webp", type: "image/webp", start: 2636420, length: 854270 },
      { name: "white_oak_veneer_diff_1k.jpg", type: "image/jpeg", start: 3490690, length: 595257 },
      { name: "Trainers.webp", type: "image/webp", start: 4085947, length: 116226 },
      { name: "Twill.webp", type: "image/webp", start: 4202173, length: 111906 },
    ],
  },
  {
    url: `${assetDirectory}/packs/room-72f46ee373340563d5d2.bin`,
    size: 4259915,
    entries: [
      { name: "white_home_studio_1k.hdr", type: "application/octet-stream", start: 0, length: 1520776 },
      { name: "modern_arm_chair_01.glb", type: "model/gltf-binary", start: 1520776, length: 932848 },
      { name: "Cable.webp", type: "image/webp", start: 2453624, length: 866148 },
      { name: "white_oak_veneer_nor_gl_1k.jpg", type: "image/jpeg", start: 3319772, length: 623607 },
      { name: "Portrait.webp", type: "image/webp", start: 3943379, length: 316536 },
    ],
  },
  {
    url: `${assetDirectory}/packs/room-55e46c6808f5309647f2.bin`,
    size: 4359337,
    entries: [
      { name: "wool_boucle_nor_gl_1k.jpg", type: "image/jpeg", start: 0, length: 1266355 },
      { name: "Terracotta.webp", type: "image/webp", start: 1266355, length: 994854 },
      { name: "Silver.webp", type: "image/webp", start: 2261209, length: 927204 },
      { name: "Masonry.webp", type: "image/webp", start: 3188413, length: 702592 },
      { name: "potted_plant_02.glb", type: "model/gltf-binary", start: 3891005, length: 468332 },
    ],
  },
  {
    url: `${assetDirectory}/packs/room-98546e230a148c6e37ff.bin`,
    size: 4275937,
    entries: [
      { name: "Daylight.gz", type: "application/gzip", start: 0, length: 1256519 },
      { name: "Plan.png", type: "image/png", start: 1256519, length: 1141878 },
      { name: "rough_linen_nor_gl_1k.jpg", type: "image/jpeg", start: 2398397, length: 916843 },
      { name: "Ponytail.webp", type: "image/webp", start: 3315240, length: 677902 },
      { name: "Sunlight.gz", type: "application/gzip", start: 3993142, length: 262357 },
      { name: "Iris.webp", type: "image/webp", start: 4255499, length: 20438 },
    ],
  },
] satisfies readonly AssetPack[];

/** Standalone images loaded directly rather than from a pack. */
export const images = {
  "Bedroom.webp": `${assetDirectory}/images/image-f2dfa5e88e11680418c6.webp`,
  "Hall.webp": `${assetDirectory}/images/image-17f19b8104bdca1625aa.webp`,
  "Item-arcs.webp": `${assetDirectory}/images/image-b266e18928c13bbc3987.webp`,
  "Item-azalea.webp": `${assetDirectory}/images/image-dfea06e4517f972d1d67.webp`,
  "Item-bistro.webp": `${assetDirectory}/images/image-9030bd16421cfc0f519b.webp`,
  "Item-block.webp": `${assetDirectory}/images/image-17743e44a1982cda0e26.webp`,
  "Item-chaise.webp": `${assetDirectory}/images/image-2d120518628dcf9c2559.webp`,
  "Item-cloud.webp": `${assetDirectory}/images/image-fd287050fabb3ea0b125.webp`,
  "Item-club.webp": `${assetDirectory}/images/image-972066f6277ba3485db1.webp`,
  "Item-coast.webp": `${assetDirectory}/images/image-efc209f775ef0a6f7624.webp`,
  "Item-cutouts.webp": `${assetDirectory}/images/image-9161bb1b14791ac37548.webp`,
  "Item-double.webp": `${assetDirectory}/images/image-92846e7fc4e1ab136103.webp`,
  "Item-drum.webp": `${assetDirectory}/images/image-5ec37ad4e8a5d3258b8d.webp`,
  "Item-fresco.webp": `${assetDirectory}/images/image-6e7893c05492441dd2d0.webp`,
  "Item-glass.webp": `${assetDirectory}/images/image-0d79d530b09c69bfec4e.webp`,
  "Item-horizon.webp": `${assetDirectory}/images/image-124ca6f7d1dfa8afcfd7.webp`,
  "Item-leather.webp": `${assetDirectory}/images/image-26a5c8917223d39de7bd.webp`,
  "Item-leaves.webp": `${assetDirectory}/images/image-dfae041efcb5ccd5f95f.webp`,
  "Item-linen.webp": `${assetDirectory}/images/image-e5bdfaa0a2786996b190.webp`,
  "Item-loop.webp": `${assetDirectory}/images/image-7b807813d2da50f303a5.webp`,
  "Item-low.webp": `${assetDirectory}/images/image-71c691a80ca50aaaf70e.webp`,
  "Item-mural.webp": `${assetDirectory}/images/image-dd7f6b22df8bc7e55e0d.webp`,
  "Item-nest.webp": `${assetDirectory}/images/image-928ef013239121025f32.webp`,
  "Item-oak.webp": `${assetDirectory}/images/image-a171eb08a9152d12c5f1.webp`,
  "Item-olive.webp": `${assetDirectory}/images/image-176255136cf647451031.webp`,
  "Item-opal.webp": `${assetDirectory}/images/image-d12bd24a35257272d461.webp`,
  "Item-pale.webp": `${assetDirectory}/images/image-34a52c3f1c2a841cf420.webp`,
  "Item-platform.webp": `${assetDirectory}/images/image-bd3e0f6b04efa33790d4.webp`,
  "Item-plinth.webp": `${assetDirectory}/images/image-6e88372e1c95a79e9c8e.webp`,
  "Item-profile.webp": `${assetDirectory}/images/image-a5056cf81515eb727bf4.webp`,
  "Item-reed.webp": `${assetDirectory}/images/image-0b700a69f16ee65b99c0.webp`,
  "Item-refectory.webp": `${assetDirectory}/images/image-70ff84b35c23893164e2.webp`,
  "Item-scallop.webp": `${assetDirectory}/images/image-f55f362a1088546e116b.webp`,
  "Item-shade.webp": `${assetDirectory}/images/image-5ed6f4de5ecc86e15a9e.webp`,
  "Item-shelf.webp": `${assetDirectory}/images/image-74fb6e09bf73bbbdd568.webp`,
  "Item-sideboard.webp": `${assetDirectory}/images/image-0e309dc006849ab10d7f.webp`,
  "Item-single.webp": `${assetDirectory}/images/image-3eec53c7c606ac182819.webp`,
  "Item-sling.webp": `${assetDirectory}/images/image-9605e4ebd516972deecc.webp`,
  "Item-spice.webp": `${assetDirectory}/images/image-30078d53db438108cb10.webp`,
  "Item-still.webp": `${assetDirectory}/images/image-a30ad09b90d5c5e8130b.webp`,
  "Item-teak.webp": `${assetDirectory}/images/image-7b6f6eaa9edcfcb42a94.webp`,
  "Item-tulip.webp": `${assetDirectory}/images/image-c7415df1a025552eb2fb.webp`,
  "Item-velvet.webp": `${assetDirectory}/images/image-264360f386e198578be1.webp`,
  "Item-work.webp": `${assetDirectory}/images/image-e854559bcf9e3f6554a5.webp`,
  "Item-writing.webp": `${assetDirectory}/images/image-d239ff862c8c9eb67bc4.webp`,
  "Kitchen.webp": `${assetDirectory}/images/image-7bb591f77ce76207ca86.webp`,
  "Living.webp": `${assetDirectory}/images/image-5bd35ba38f8cb1c2cf91.webp`,
  "View-maximal.webp": `${assetDirectory}/images/image-a666675262337aa0ea7d.webp`,
  "View-minimal.webp": `${assetDirectory}/images/image-46b1b56961d56a105e22.webp`,
  "View-modern.webp": `${assetDirectory}/images/image-a15bb918c3d9bae4e926.webp`,
  "View-office.webp": `${assetDirectory}/images/image-ab654fd310ca2dfcdcd4.webp`,
  "View-original.webp": cover,
};

export const blossomBlvdAssets = { cover, packs: assetPacks, images } satisfies ApartmentAssets;
