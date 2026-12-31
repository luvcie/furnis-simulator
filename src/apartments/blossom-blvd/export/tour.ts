const previewPhotos = new Set(["Bedroom.webp", "Hall.webp", "Kitchen.webp", "Living.webp"]);

function scriptData(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

export interface TourDocumentInput {
  opening: unknown;
  media: Record<string, string>;
  appMarkup: string;
}

export function createTourDocument({ opening, media, appMarkup }: TourDocumentInput): Blob {
  const head = document.head.cloneNode(true) as HTMLHeadElement;
  // The downloaded page runs with its embedded scene and styles.
  head.querySelectorAll("script, link, style:not(#viewer-styles)").forEach((script) => script.remove());

  const roomMedia = Object.fromEntries(Object.entries(media).filter(([name]) =>
    !previewPhotos.has(name) && !name.startsWith("Item-") && !name.startsWith("View-"),
  ));

  return new Blob([
    '<!doctype html><html lang="en">',
    head.outerHTML,
    "<body>",
    appMarkup,
    '<script type="application/json" id="opening">',
    scriptData(opening),
    "</script>",
    '<script id="files">window.MEDIA=',
    scriptData(roomMedia),
    ";</script>",
    document.getElementById("boot")?.outerHTML ?? "",
    document.getElementById("credits")?.outerHTML ?? "",
    "</body></html>",
  ], { type: "text/html;charset=utf-8" });
}
