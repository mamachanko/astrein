import { printSpielzettel } from "./print.ts";
import type { Result } from "./results.ts";
import { element } from "./view.ts";

const dialog = element<HTMLDialogElement>("#sharing");
const picture = element<HTMLImageElement>("#spielzettel");
const share = element<HTMLButtonElement>("#share");
const status = element("#share-status");

let latest = { pending: false };

export function nativePromptOpen() {
  return dialog.open && latest.pending;
}

function clearPreview() {
  if (picture.src) URL.revokeObjectURL(picture.src);
  picture.removeAttribute("src");
  picture.hidden = true;
  share.disabled = true;
  share.onclick = null;
  status.textContent = "";
}

dialog.onclose = () => {
  if (!dialog.open) clearPreview();
};

export async function showShare({ record }: Result) {
  clearPreview();
  const preview = { pending: false };
  latest = preview;
  status.textContent = "Bild wird erstellt …";
  dialog.showModal();
  try {
    const { file, alt } = await printSpielzettel(record);
    if (!dialog.open || latest !== preview) return;
    status.textContent = "";
    picture.alt = alt;
    picture.src = URL.createObjectURL(file);
    picture.hidden = false;
    share.disabled = false;
    share.onclick = async () => {
      if (preview.pending) return;
      const data = { files: [file] };
      status.textContent = "";
      try {
        if (navigator.share && navigator.canShare?.(data)) {
          preview.pending = true;
          await navigator.share(data);
          return;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
      } finally {
        preview.pending = false;
      }
      if (!dialog.open || latest !== preview) return;
      const download = document.createElement("a");
      download.download = file.name;
      download.href = picture.src;
      download.click();
      status.textContent = "Bild speichern und als Anhang teilen.";
    };
  } catch {
    if (dialog.open && latest === preview)
      status.textContent =
        "Bild konnte nicht erstellt werden. Bitte versuche es erneut.";
  }
}
