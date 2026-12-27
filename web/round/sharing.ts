import { printSpielzettel } from "./print.ts";
import type { Result } from "./results.ts";
import { element } from "./view.ts";

let openPrompts = 0;

export function nativePromptOpen() {
  return openPrompts > 0;
}

async function openShareSheet(data: ShareData) {
  if (!navigator.share || !navigator.canShare?.(data)) return "unavailable";
  openPrompts++;
  try {
    await navigator.share(data);
    return "sent";
  } catch (error) {
    // A second tap while the sheet opens is an InvalidStateError.
    return error instanceof DOMException &&
      ["AbortError", "InvalidStateError"].includes(error.name)
      ? "cancelled"
      : "unavailable";
  } finally {
    openPrompts--;
  }
}

export function setupSharing(button: HTMLButtonElement, help: HTMLElement) {
  const icon = element<SVGUseElement>("use", button);
  let current: Result;
  let confirmation: number | undefined;

  function clear() {
    window.clearTimeout(confirmation);
    icon.setAttribute("href", "#share-icon");
    const picture = help.querySelector("img");
    if (picture) URL.revokeObjectURL(picture.src);
    help.replaceChildren();
    help.className = "";
  }

  function confirm() {
    icon.setAttribute("href", "#sent-icon");
    help.className = "spoken";
    help.textContent = "Geteilt";
    confirmation = window.setTimeout(clear, 1800);
  }

  function offerPicture(file: File, alt: string) {
    const picture = new Image();
    picture.src = URL.createObjectURL(file);
    picture.alt = alt;
    help.replaceChildren("Bild speichern und als Anhang teilen.", picture);
    help.scrollIntoView({ block: "nearest" });
    const download = document.createElement("a");
    download.download = file.name;
    download.href = picture.src;
    download.click();
  }

  return function offer(result: Result) {
    current = result;
    clear();
    const draw = () => printSpielzettel(result.record).catch(() => undefined);
    // Draw before the tap. Browsers only open the share sheet right after one.
    let drawing = draw();
    let waiting = false;
    button.hidden = false;
    button.onclick = async () => {
      if (waiting) return;
      clear();
      waiting = true;
      const ticket = await drawing;
      waiting = false;
      if (current !== result) return;
      if (!ticket) {
        help.textContent =
          "Bild konnte nicht erstellt werden. Bitte versuche es erneut.";
        drawing = draw();
        return;
      }
      const outcome = await openShareSheet({ files: [ticket.file] });
      if (current !== result) return;
      if (outcome === "sent") confirm();
      if (outcome === "unavailable") offerPicture(ticket.file, ticket.alt);
    };
  };
}
