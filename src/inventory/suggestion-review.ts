import { belongingKinds, type Belonging } from "../maps/schema.ts";
import type { UnitSystem } from "../maps/units.ts";
import { possibleRepeat, type Detection } from "../photos/detection.ts";
import { presets } from "./presets.ts";
import type { Suggestion } from "./suggestions.ts";

export function reviewCandidates(
  list: HTMLElement, items: Suggestion[], existing: Belonging[], units: UnitSystem,
  refresh: () => void, detections?: Detection[],
) {
  const unit = units === "metric" ? "cm" : "in";
  const meters = units === "metric" ? 0.01 : 0.0254;
  const display = (n: number) => String(Number((n / meters).toFixed(3)));
  const labels = new Set(existing.map(entry => entry.label.toLowerCase()));
  const urls: string[] = [];
  const choices = items.map((item, index) => {
    const detection = detections?.[index];
    const repeat = detection && possibleRepeat(detection, detections!.slice(0, index));
    const duplicate = labels.has(item.label.toLowerCase()) || !!repeat;
    if (!detection) labels.add(item.label.toLowerCase());
    const row = document.createElement("article");
    row.innerHTML = `
      <label class="suggestion-row">
        <input type="checkbox">
        <span><strong></strong><small></small><span class="suggestion-size"></span></span>
      </label>
      <details><summary>Edit details</summary></details>`;
    const check = row.querySelector("input")!;
    check.checked = item.confidence !== "low" && !duplicate;
    check.onchange = refresh;
    const label = row.querySelector("label")!;
    const title = row.querySelector("strong")!;
    const dimensions = row.querySelector(".suggestion-size")!;
    const confidence = row.querySelector("small")!;
    const details = row.querySelector("details")!;
    if (detection) {
      const image = document.createElement("img");
      image.alt = "";
      image.loading = "lazy";
      image.src = URL.createObjectURL(detection.preview);
      urls.push(image.src);
      check.after(image);
    }
    const indicator = repeat ? `May match photo ${repeat.photo + 1}` : duplicate ? "Possible duplicate" : "";
    confidence.textContent = [detection && "Photo " + (detection.photo + 1), item.confidence + " confidence", indicator].filter(Boolean).join(" · ");
    if (item.confidence === "low" || duplicate) confidence.className = "uncertain";
    if (item.note) {
      const note = document.createElement("p");
      note.textContent = item.note;
      label.append(note);
    }
    const axes = ["width", "depth", "height"] as const;
    let sizeSource = detection ? item.x !== undefined ? "Scaled footprint" : "Default size" : "";
    function summarize() {
      title.textContent = item.label;
      const size = axes.map(axis => Number(((item[axis] ?? presets[item.kind][axis]) / meters).toFixed(1))).join(" × ");
      dimensions.textContent = [presets[item.kind].label, item.material, `≈ ${size} ${unit}`,
        sizeSource].filter(Boolean).join(" · ");
    }
    summarize();
    // Only the expanded candidates need a set of form controls.
    details.ontoggle = () => {
      if (!details.open || details.querySelector("form")) return;
      const form = document.createElement("form");
      form.innerHTML = `
        <div class="inv-fields">
          <label>Name<input name="label" required maxlength="120"></label>
          <label>Shape<select name="kind"></select></label>
        </div>
        <div class="inv-fields">
          <label>Material<input name="material" placeholder="Unknown" maxlength="60"></label>
          <label>Color<input name="color" type="color"></label>
        </div>
        <div class="inv-fields">${axes.map(axis =>
          `<label>${axis[0].toUpperCase() + axis.slice(1)} (${unit})<input name="${axis}" type="number" step="any" min="${0.001 / meters}" max="${10 / meters}" required></label>`
        ).join("")}</div>`;
      form.onsubmit = event => event.preventDefault();
      const field = (key: string) => form.elements.namedItem(key) as HTMLInputElement;
      const kind = form.querySelector("select")!;
      for (const key of belongingKinds) kind.add(new Option(presets[key].label, key));
      kind.value = item.kind;
      field("label").value = item.label;
      field("material").value = item.material ?? "";
      function fill() {
        for (const axis of axes) field(axis).value = display(item[axis] ?? presets[item.kind][axis]);
        field("color").value = item.color ?? presets[item.kind].color;
      }
      fill();
      form.oninput = event => {
        const input = event.target as HTMLInputElement;
        if (input === field("label")) {
          input.setCustomValidity(input.value.trim() ? "" : "Enter a name.");
          item.label = input.value.trim();
        } else if (input.name === "kind") {
          item.kind = kind.value as Belonging["kind"];
          fill();
        } else if (input.name === "material") item.material = input.value.trim() || undefined;
        else if (input.name === "color") item.color = input.value;
        else if (input.validity.valid) {
          item[input.name as typeof axes[number]] = input.valueAsNumber * meters;
          sizeSource = "Edited size";
        }
        summarize();
      };
      details.append(form);
    };
    list.append(row);
    return { check, item, details };
  });
  return {
    checked: () => choices.filter(choice => choice.check.checked).map(choice => choice.item),
    validate() {
      for (const { check, details } of choices) {
        const form = details.querySelector("form");
        if (check.checked && form && !form.checkValidity()) {
          details.open = true;
          form.reportValidity();
          return false;
        }
      }
      return true;
    },
    dispose() {
      list.replaceChildren();
      for (const url of urls) URL.revokeObjectURL(url);
    },
  };
}
