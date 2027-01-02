# Furnis inventory over MCP

A vision agent can review a live selection in Furnis or work from an exported file. Both workflows require your approval before adding items.

## Live photo review

Run `bun install` in the project directory. Configure your vision agent to start this stdio MCP server on the same computer as the browser. Replace the example path with the absolute path to the script. Use the full path to Bun if your client needs it.

```json
{
  "mcpServers": {
    "furnis-photos": {
      "command": "bun",
      "args": ["/path/to/furnis_simulator/scripts/mcp.ts", "--live"]
    }
  }
}
```

1. Start Furnis with `bun run dev`. In a custom floor plan, open **Photos**, choose a room, piece of furniture, drawer or shelf and drop in your photos. For a room, choose a piece under **Suggest items for** or leave the session view-only.
2. Open **Photo assistant** and choose **Share with local agent**. Keep the dialog open. You can also start from **Photos & belongings** in the inventory. There the selected surface determines which photos are shared.
3. Ask the agent to “Use get_photo_context, inspect each image with read_photo and propose_items for objects missing from this surface. Flag uncertain guesses and avoid duplicates across angles.”
4. Review the suggestions in Furnis. Choose **Add selected**, then **Save changes** or **Save inventory**. Canceling the draft discards the additions.

The server listens on `127.0.0.1:8766` and accepts a single share from `http://127.0.0.1:8765` or `http://localhost:8765`. For a custom app port, set the same `PORT` environment variable in Vite and the MCP client. Start only one live server at a time. Use this on a trusted machine and make sure your agent started the server before sharing.

- `get_photo_context` returns the location, photo count and a temporary session ID. An optional destination includes surface measurements in meters and existing item names. Room geometry, unrelated locations, local attachment IDs and models stay in the browser.
- `read_photo` takes the session ID and a one-based photo number. Request one image at a time. The agent may send photos and labels to its provider.
- `propose_items` takes the session ID and 1 to 100 items using the item fields below. The browser checks the batch and presents it for review. Storage placement is automatic. A view-only session cannot receive proposals.

**Stop sharing**, closing the dialog, a successful proposal or the 15-minute timeout ends access. This cannot recall data already read by an agent. The live workflow creates no JSON files. Layout and transfer proposals still use the export workflow below.

## Share one piece of furniture by file

1. Select the piece in your custom floor plan and open **Photos & belongings**.
2. Add furniture photos. A shot from above showing the corners helps with placement. Check the dimensions and remove any private photos you want to keep out of the export.
3. Choose **Photo assistant** → **Export for agent**. The resulting `furnis-reference.json` contains that piece, its measurements, its existing belongings and their linked photos. It omits the room layout, other furniture and GLB files.

Keep this export outside the repository. The server runs locally and makes no network requests. Your MCP client may send the photos and inventory it reads to the model provider. A full apartment backup gives the client access to every piece and its attached photos. Prefer the single-piece export.

## Connect a vision agent to an export

Run `bun install` in the project directory. Configure your MCP client to launch the server over stdio. Replace both example paths with absolute paths on your machine. If your client cannot find Bun, use the absolute path printed by `command -v bun` for the command.

```json
{
  "mcpServers": {
    "furnis": {
      "command": "bun",
      "args": [
        "/path/to/furnis_simulator/scripts/mcp.ts",
        "/path/to/Downloads/furnis-reference.json"
      ]
    }
  }
}
```

The equivalent command from the project directory is `bun run mcp "/path/to/Downloads/furnis-reference.json"`. It waits for MCP messages on standard input. The client starts this process for you. Restart it after changing the export.

Ask the agent to do the following.

> Use list_furniture to find my desk and read_photo to inspect its photos. Identify objects that aren't already in my inventory. Use the desk dimensions for scale. Explain uncertain measurements in each item's note. Call propose_items once for this desk and tell me the resulting filename.

## Review and save

The server writes a new `furnis-<uuid>.suggestions.json` beside the export on each successful proposal. It leaves the export and live apartment unchanged. On the same piece, open **Photo assistant** → **Import suggestions**, choose the file, check the proposed items and click **Add selected**. Adjust positions and measurements as needed, then choose **Save inventory**. Delete the export and proposals when finished.

## Propose a layout

In **Photos & belongings**, choose **Organize** → **Compare an agent’s layout** → **Export for agent**. This creates a single-piece reference with the current draft’s measurements, named storage spaces and item locations. Photos, models and the room plan stay out. Point the MCP client above at `furnis-layout-reference.json` and restart the server. You can also use a Photo assistant export if the agent needs photos.

Try this request with your own priorities.

> Use list_furniture to find my desk. Keep the keyboard in reach and leave the front right clear for writing. Put spare cables in the left drawer if they fit. Flag possible duplicates for me to review. Use propose_layout to save the moves and explain the reason for each one.

Choose **Import layout** on the same piece and select the new `.layout.json` file next to the reference. Review the moves before applying them to the draft. The local server and the app both check that items still exist, stay within the surface and avoid overlaps. If the inventory has changed, make a fresh export. Keep the proposal private because it also contains inventory details.

For a named drawer or shelf, use `location: "inside"` and the matching `compartmentId` from the piece’s `compartments` list. Omitting the ID assigns general **Inside** storage. For a specific position, include `x`, `z` and `angle` together. The origin is the center of the storage floor, with positive x to the right, positive z toward the front and angles in radians. Omit all three to let Furnis look for a free position, including a quarter turn if necessary.

Furnis checks the final contents of each destination, allowing swaps between drawers. It rejects overlaps, items outside the floor, excessive height and excess volume. Automatic placement searches a grid and can miss tight fits. You can propose exact positions instead. Choose **Compare storage in 3D** to review each drawer or closet shelf before applying the moves.

## Move items between pieces

1. Choose **Export** in the floor plan. Leave photos and 3D models unchecked for an inventory-only review. The local export still includes the floor plan. The agent can read room names, furniture and belongings across the apartment. Keep the file private.
2. Point Furnis MCP at that apartment export and restart the server. Ask the agent to call `list_furniture` followed by `propose_transfers`. For example, “Move spare chargers from my living room desk to the bedroom drawer. Leave the phone on the desk. Explain each move.”
3. In the floor plan, open **Search & review clutter** → **Review moves between rooms** → **Import moves**. Choose the new `.moves.json` file next to the export.
4. Check every source, destination and reason. **Open draft** stages all moves together. Use the furniture menu to inspect each destination, then save or cancel the whole draft.

Furnis checks both ends of each move against the export. It removes outgoing items from the draft before finding space for incoming ones, so full drawers can swap contents. If any move fails, the whole proposal is rejected. A changed inventory may require a fresh export. The proposal contains details about the affected pieces and their contents.

## File mode tool contract

| Tool | Input and output |
| --- | --- |
| `list_furniture` | Takes no arguments. Returns furniture IDs, room names where available, usable surface dimensions, storage dimensions in meters, estimated free volume in liters, existing belongings and linked photo IDs as JSON text. |
| `read_photo` | Takes one `photoId` from the listing. Returns an MCP JPEG image block. |
| `propose_layout` | Takes `furnitureId` and 1–250 `moves`. Each needs an existing belonging’s `id`, a short `reason` and a `location`. For `top`, supply `x`, `z` and `angle`. For a named space, optionally supply `x`, `z` and `angle` together. Unlisted items stay in place. |
| `propose_transfers` | Takes 1–100 `moves`. Each needs `fromId` and `toId` (different furniture IDs), `itemId`, `reason` and `location` (`top` or `inside`). Include `compartmentId` for a named space inside the destination. Furnis chooses the position. |
| `propose_items` | Takes `furnitureId` and an array of 1–100 new `items`. Saves the following JSON structure with `version` and `apartmentId` added by the server. |

```json
{
  "version": 1,
  "apartmentId": "id-from-the-export",
  "furnitureId": "replace-with-the-listed-id",
  "items": [
    {
      "label": "Blue mug",
      "kind": "mug",
      "confidence": "medium",
      "width": 0.11,
      "depth": 0.085,
      "height": 0.1,
      "x": 0.24,
      "z": -0.15,
      "angle": 0,
      "color": "#36547c",
      "material": "Ceramic",
      "note": "The handle is partly hidden, so the width is approximate."
    }
  ]
}
```

Each item needs a label, a kind (`box`, `book`, `mug`, `laptop`, `keyboard`, `bottle`, `plant` or `phone`) and confidence (`low`, `medium` or `high`). The optional material field accepts up to 60 characters. Leave it out if the material is unclear. Compare angles before suggesting an item twice. Omitted measurements use the preset defaults. Measurements are in meters. The origin is the center of the unrotated top, with positive x pointing right and positive z pointing down. Give both coordinates or omit both for automatic placement. Positive angles rotate counterclockwise in radians.
