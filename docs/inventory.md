# Recreate a desk

1. Open a custom apartment in **Edit**, or create one and choose a starter layout.
2. Choose **Furnish** (B), select **Measured desk**, and click the plan. Enter the width, depth and height. In metric mode, enter meters or add a unit like `140cm`. The catalog writing desk includes a chair, so its work surface is smaller than the full footprint.
3. Choose **Photos & belongings**. Drop a wide shot under **Furniture photos**. A view from above with all four corners visible is useful for estimating where things sit. Use additional angles for details.
4. Add items, drag them on the surface and adjust their measurements. Arrow keys move a focused item by 1 cm, or 5 cm with Shift. Select **Inside** to keep an item in the inventory but hide it from the tabletop. You can also attach photos to individual items.
5. Choose **Save inventory**, then **Walk in 3D**. Moving or rotating the furniture carries its belongings with it. From the 3D Furnish panel, select a piece and choose **Manage belongings** to reopen its inventory.

Coverage estimates the union of the visible rectangular footprints, so overlapping items count only once. The editor allows manual overlap and models up to 250 belongings per piece.

## Measure storage and find a belonging

1. In **Photos & belongings**, choose **+ Add storage**. Pick **Drawer** for an open top or **Closet / shelf** for an open front. Name it and enter the clear interior width, depth and height. For a closet, add one space per shelf or floor level. Each piece supports up to 32 spaces.
2. Choose a surface above the diagram. Add items directly there, or select an existing item and change **Location**. You can also switch surfaces and choose **Move selected here**. **Inside** keeps an item in the inventory without assigning it a position. Removing a space returns its contents to **Inside**.
3. Drag items into place, use the arrow keys to fine-tune them, or change **Rotation**. Each level has its own floor. Furnis warns when footprints overlap or an item extends beyond the measurements. You can save the draft with warnings to finish measuring later.
4. Choose **View in 3D** to inspect the open space before saving. Drag to orbit and scroll or pinch to zoom. The cutaway uses your measurements independently of the furniture’s exterior model. **Save inventory** keeps the arrangement. In the walkthrough, select the piece under **Furnish** and choose **Look inside**.
5. Under **Furniture & belongings**, open **Search & review clutter** and enter part of an item, room, furniture or space name. For example, try `charger drawer`. Select a result to open that item and its storage level.

Free volume is an estimate based on rectangular measurements. A 40 × 30 × 12.5 cm drawer holds 15 L before adding items. Gaps and irregular shapes can reduce usable space. Items stand upright in one layer per level. Stacking and hanging are not simulated.

## Move belongings between rooms

1. Open **Photos & belongings** on the source piece, or find an item through **Search & review clutter**.
2. Select the item and choose **Move to…** in **Item details**. Furniture is grouped by room. Choose a piece, then a surface, drawer, shelf or unassigned **Inside** location.
3. Check the highlighted position and choose **Move to draft**. Furnis opens the destination with the item selected. Drag it to fine-tune its position. The item's measurements, photos and model move with it.
4. Use the furniture menu at the top to switch pieces and make more changes. **Save inventory** saves the entire draft. **Cancel** discards it. After saving, a single **Undo** restores all affected pieces.

Furnis tries the current orientation and a quarter turn on a bounded grid. If it cannot find a free position, try another location or make room first. Unassigned **Inside** has no measured capacity or 3D position. You can also [review an agent’s moves across the apartment](mcp.md#move-items-between-pieces).

## Review clutter and compare layouts

After saving some belongings, choose **Search & review clutter** under **Furniture & belongings** in the floor plan. The overview lists overlapping pairs first, then the most covered surfaces. The apartment percentage divides the total occupied area by the total usable surface area of furniture with recorded belongings. Empty inventories and pieces without a supporting surface contribute no area.

Choose a piece and open **Organize** below its top view. Green shows the clear strip at the front. The local suggestion tries to move items into rows along the back, preserving rotations and keeping everything on the surface. It only appears if it frees more space at the front or resolves overlap. Matching numbers identify the same item in both diagrams on surfaces with up to 12 items.

To compare a different layout, follow the [agent layout instructions](mcp.md#propose-a-layout). When a suggestion changes what’s on the surface, choose **Compare in 3D**. Switch between **Current** (including your unsaved edits) and **Proposed** from the same camera angle. Drag to orbit, scroll to zoom, or choose **First person** and walk with WASD or the arrow keys. **Focus item** brings you back to the furniture. For a move into, out of or within a measured space, choose **Compare storage in 3D**. Switch drawers or closet shelves from the menu at the top and compare the two layouts on each level.

Choose **Back to review** or press Escape to leave the preview without making changes. Choose **Apply to draft** to try an arrangement. Adjust individual items, then choose **Save inventory** to keep it. Cancel discards the draft, and **Undo** in the floor plan restores the previous inventory after saving. No suggestion deletes belongings.

## Identify objects in a photo

Choose **Photos** on the floor plan. Select a room, piece of furniture, drawer or shelf, then drop in one or more photos. You can switch locations to add another batch before saving. For a room photo, choose the piece that should receive new items or leave it view-only. A drawer or shelf can also receive photos directly in **Photos & belongings** when its surface is selected. Removing the storage space keeps its photos with the furniture.

### Scan on this device

Choose a destination for the items and open **Photo assistant**. **Scan photos** runs a small object detector in your browser. The detector loads only when you start a scan. It processes one image at a time and stops when finished, canceled or after 100 suggestions. The model and runtime come from the same server as Furnis. Photos stay on this device during a local scan.

For a size estimate, put an overhead photo first, with the front edge of the surface at the bottom. Open **Estimate sizes from a top-down photo** before scanning. Tap two opposite corners of the measured surface, or choose **Use full photo** if it fills the picture. Furnis scales the width, depth and position of objects fully inside that rectangle. Perspective, protruding parts and camera tilt can distort the estimate. Height, objects outside the rectangle and additional views use preset dimensions.

Check the cropped previews before adding anything. Repeated names already in the inventory, low confidence detections and similar objects across views start unchecked. Matching uses the object category and sampled color. It can miss a repeat under different lighting or flag two identical objects. **Edit details** lets you correct the name, 3D shape, measurements, material and color. Confirm with **Add selected**, then save the draft.

The detector recognizes a limited set of common objects including laptops, phones, books, cups and plants. Some objects use a box as their starting shape. The scanner samples color near each object's center. For materials and unusual objects, use a vision agent or enter the details yourself.

### Use a vision agent

With a [live MCP connection](mcp.md#live-photo-review), open **Photo assistant** and choose **Share with local agent**. Ask your agent to inspect the photos. Check its suggestions in the dialog and choose **Add selected**. Choose **Save changes** to keep the draft, or **Cancel** to discard it. Sharing one location excludes photos from other locations and individual belongings.

### Use a file instead

Open **Photo assistant** in the inventory and choose **Export for agent**. This shares one piece of furniture, its measurements, its belongings and their linked photos. Follow the [MCP setup guide](mcp.md) to have a vision agent inspect the photos and save a suggestions file. Furnis does not upload photos automatically. Your agent may send them to its provider.

Choose **Import suggestions** on the same piece. Low-confidence guesses and repeated names start unchecked. Select the objects you recognize and choose **Add selected**. The editor uses simple 3D shapes and approximate measurements. If an object has no free space on top, it goes **Inside**. Adjust the draft and choose **Save inventory** to keep it.

## Attach a detailed 3D model

Choose **Attach GLB** for a measured desk, custom furniture or an individual belonging. The viewer fits the model to the width, depth and height you entered. For a table, make sure the top of the model is the work surface. Use **Detach** to return to the simple shape.

Use a self-contained, static glTF 2.0 binary with a single scene, uncompressed triangle meshes and embedded PNG or JPEG textures. Each file can contain up to 100,000 triangles, 64 mesh parts and 8 megapixels of textures, with at most 2048 pixels per side. The file size limit is 16 MiB.

The walkthrough loads detailed models on demand. Stored items load when you open their drawer or closet shelf. Unassigned **Inside** items appear only in the inventory. If a model is missing or would exceed the apartment's rendering budget, the viewer keeps its simple shape and shows a notice.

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
