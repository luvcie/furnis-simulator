# Recreate a desk

1. Open a custom apartment in **Edit**, or create one and choose a starter layout.
2. Choose **Furnish** (B), select **Measured desk**, and click the plan. Enter the width, depth and height. In metric mode, enter meters or add a unit like `140cm`. The catalog writing desk includes a chair, so its work surface is smaller than the full footprint.
3. Choose **Photos & belongings**. Drop a wide shot under **Furniture photos**. A view from above with all four corners visible is useful for estimating where things sit. Use additional angles for details.
4. Add items, drag them on the surface and adjust their measurements. Arrow keys move a focused item by 1 cm, or 5 cm with Shift. Select **Inside** to keep an item in the inventory but hide it from the tabletop. You can also attach photos to individual items.
5. Choose **Save inventory**, then **Walk in 3D**. Moving or rotating the furniture carries its belongings with it. From the 3D Furnish panel, select a piece and choose **Manage belongings** to reopen its inventory.

Coverage estimates the union of the visible rectangular footprints, so overlapping items count only once. The editor allows manual overlap and models up to 250 belongings per piece.

## Measure storage and find a belonging

1. Open **Photos & belongings** and choose **+ Add storage**. Name a drawer, shelf or bin. Enter the usable width, depth and height inside it in centimeters or inches. Each piece can have up to 32 spaces.
2. Select a belonging and choose the space under **Location**. **Inside** remains available for items whose exact location you haven’t recorded. Removing a space returns its contents to **Inside**. Stored items stay hidden in 3D.
3. Choose **Save inventory**. Under **Furniture & belongings**, open **Search & review clutter** and enter part of an item, room, furniture or space name. For example, try `charger drawer`. Select a result to open that item.

Free volume is an estimate based on rectangular measurements. A 40 × 30 × 12.5 cm drawer holds 15 L before adding items. Furnis checks upright dimensions in either horizontal orientation and subtracts each item’s volume. Gaps and irregular shapes can reduce usable space. You can save a manual assignment even when the measurements trigger a warning.

## Review clutter and compare layouts

After saving some belongings, choose **Search & review clutter** under **Furniture & belongings** in the floor plan. The overview lists overlapping pairs first, then the most covered surfaces. The apartment percentage divides the total occupied area by the total usable surface area of furniture with recorded belongings. Empty inventories and pieces without a supporting surface contribute no area.

Choose a piece and open **Organize** below its top view. Green shows the clear strip at the front. The local suggestion tries to move items into rows along the back, preserving rotations and keeping everything on the surface. It only appears if it frees more space at the front or resolves overlap. Matching numbers identify the same item in both diagrams on surfaces with up to 12 items.

To compare a different layout, follow the [agent layout instructions](mcp.md#propose-a-layout). Choose **Apply to draft** to try an arrangement. Adjust individual items, then choose **Save inventory** to keep it. Cancel discards the draft, and **Undo** in the floor plan restores the previous inventory after saving. No suggestion deletes belongings.

## Identify objects in a photo

Open **Photo assistant** in the inventory and choose **Export for agent**. This shares one piece of furniture, its measurements, its belongings and their linked photos. Follow the [MCP setup guide](mcp.md) to have a vision agent inspect the photos and save a suggestions file. Furnis does not upload photos automatically. Your agent may send them to its provider.

Choose **Import suggestions** on the same piece. Low-confidence guesses and repeated names start unchecked. Select the objects you recognize and choose **Add selected**. The editor uses simple 3D shapes and approximate measurements. If an object has no free space on top, it goes **Inside**. Adjust the draft and choose **Save inventory** to keep it.

## Attach a detailed 3D model

Choose **Attach GLB** for a measured desk, custom furniture or an individual belonging. The viewer fits the model to the width, depth and height you entered. For a table, make sure the top of the model is the work surface. Use **Detach** to return to the simple shape.

Use a self-contained, static glTF 2.0 binary with a single scene, uncompressed triangle meshes and embedded PNG or JPEG textures. Each file can contain up to 100,000 triangles, 64 mesh parts and 8 megapixels of textures, with at most 2048 pixels per side. The file size limit is 16 MiB.

The viewer loads detailed models on demand and skips items stored inside furniture. If a model is missing or would exceed the apartment's rendering budget, the viewer keeps its simple shape and shows a notice.

## Keep a backup

The floor plan and inventory live in browser storage. Photos up to 25 MiB, 50 megapixels and 16,384 pixels per side are resized to JPEGs up to 1920 pixels on the longest edge and stored in IndexedDB on the same origin. Keep your original images. Changing browser, port or device will not transfer that data.

Canceling the inventory dialog removes the uploads you added to that draft. Previously saved attachments stay available for undo until the last apartment view closes.

On HTTPS or localhost, browsers with Web Locks coordinate saves across tabs. If another tab saves first, export your draft before reloading. On browsers without Web Locks, edit in one tab at a time. Those browsers keep detached files until you delete the apartment.

Choose **Export** for a portable backup. Detailed 3D models are included by default. Reference photos are optional and start unchecked. Use **Import JSON** on the apartment picker to restore a separate copy. Backups have a limit of 64 MiB and 256 unique photos. Keep photo-inclusive backups private. The app does not upload them.

## Alternative workflow for a whole apartment

For access to the entire plan and inventory, export with photos and run the following in the project directory. This gives the agent access to photos from every room. Use **Photo assistant** above for a single piece.

```sh
bun run inventory unpack ~/Downloads/my-apartment.apartment.json
```

This prints a new private temporary folder containing the plan, a reference guide with object presets and surface dimensions, and JPEGs named by photo ID. Give a trusted vision agent access to the folder. The agent's provider may process the images remotely.

> Look at the photos linked to my desk. Use guide.json for dimensions and supported shapes. Add the visible items to the desk in apartment.json, keeping existing entries and IDs. Estimate uncertain measurements, tell me which ones you guessed and flag objects you can't identify. Don't remove anything.

Pack the edited folder using its actual path.

```sh
bun run inventory pack /path/to/furnis-inventory-folder
```

Import the resulting proposal from the picker and review it alongside the original. The commands run locally, without a model, account, or MCP server. Remove the temporary folder when finished.
