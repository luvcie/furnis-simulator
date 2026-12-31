import { designLabel } from "../design/layout-storage.ts";

function downloadFile(filename: string, source: Blob | string) {
  const link = document.createElement("a");
  const hasObjectUrl = source instanceof Blob;
  link.href = hasObjectUrl ? URL.createObjectURL(source) : source;
  link.download = filename;
  document.body.append(link);
  link.click();
  if (hasObjectUrl) {
    setTimeout(() => URL.revokeObjectURL(link.href), 3e4);
  }
  link.remove();
}
const designExportName = (layout: any) => "Blossom Blvd - " + designLabel(layout).replace(" \xB7 ", " - ");
function exportLayoutJson(layout: any) {
  downloadFile(
    designExportName(layout) + ".json",
    new Blob([JSON.stringify({ residence: "2016 Blossom Blvd", version: 1, layout }, null, 2)], {
      type: "application/json",
    }),
  );
}

export { downloadFile, designExportName, exportLayoutJson };
