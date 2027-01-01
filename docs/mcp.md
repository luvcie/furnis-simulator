# Furnis Photo assistant over MCP

Use a vision-capable agent to suggest belongings from desk photos. The agent identifies the objects. The local MCP server reads one export and saves suggestions for you to review.

## Share one piece of furniture

1. Select the piece in your custom floor plan and open **Photos & belongings**.
2. Add furniture photos. A shot from above showing the corners helps with placement. Check the dimensions and remove any private photos you want to keep out of the export.
3. Choose **Photo assistant** → **Export for agent**. The resulting `furnis-reference.json` contains that piece, its measurements, its existing belongings and their linked photos. It omits the room layout, other furniture and GLB files.

Keep this export outside the repository. The server runs locally and makes no network requests. Your MCP client may send the photos and inventory it reads to the model provider. A full apartment backup gives the client access to every piece and its attached photos. Prefer the single-piece export.

## Connect a vision agent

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

## Tool contract

| Tool | Input and output |
| --- | --- |
| `list_furniture` | Takes no arguments. Returns furniture IDs, usable surface dimensions, existing belongings and linked photo IDs as JSON text. |
| `read_photo` | Takes one `photoId` from the listing. Returns an MCP JPEG image block. |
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
      "note": "The handle is partly hidden, so the width is approximate."
    }
  ]
}
```

Each item needs a label, a kind (`box`, `book`, `mug`, `laptop`, `keyboard`, `bottle`, `plant` or `phone`) and confidence (`low`, `medium` or `high`). Omitted measurements use the preset defaults. Measurements are in meters. The origin is the center of the unrotated top, with positive x pointing right and positive z pointing down. Give both coordinates or omit both for automatic placement. Positive angles rotate counterclockwise in radians.
