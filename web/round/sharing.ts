import { formatFingerprint } from "../../rules/fingerprint.ts";
import { countIsograms } from "../../rules/round.ts";
import type { Result } from "./results.ts";
import { element, germanDate } from "./view.ts";

const dialog = element<HTMLDialogElement>("#sharing");
const preview = element("#share-message");
const link = element("a", preview);
const dots = element("#dots");
const manual = element<HTMLTextAreaElement>("#manual");
const more = element("#share-more");
const copy = element("#copy");
const status = element("#share-status");

function updateOverflow() {
  const message = preview.hidden ? manual : preview;
  more.hidden =
    message.scrollHeight - message.clientHeight - message.scrollTop <= 1;
}

const resize = new ResizeObserver(updateOverflow);
for (const message of [preview, manual]) {
  resize.observe(message);
  message.onscroll = updateOverflow;
}

let timeout: number | undefined;
let latest = { pending: false };

export function nativePromptOpen() {
  return dialog.open && latest.pending;
}

// A clipboard prompt or share sheet can outlive the result it was opened for.
function resetShareAction() {
  window.clearTimeout(timeout);
  copy.classList.remove("copied");
  status.textContent = "";
  latest = { pending: false };
  return latest;
}

copy.onclick = async () => {
  const request = resetShareAction();
  const text = preview.textContent;
  try {
    request.pending = true;
    await navigator.clipboard.writeText(text);
  } catch {
    if (request !== latest) return;
    preview.hidden = true;
    manual.hidden = false;
    manual.value = text;
    manual.focus();
    manual.select();
    status.textContent = "Text markiert. Jetzt manuell kopieren.";
    return;
  } finally {
    request.pending = false;
  }
  if (request !== latest) return;
  copy.classList.add("copied");
  status.textContent = "Kopiert";
  timeout = window.setTimeout(resetShareAction, 1500);
};

element("#share").onclick = async () => {
  const request = resetShareAction();
  const data = { text: preview.textContent };
  try {
    if (navigator.share && navigator.canShare?.(data) !== false) {
      request.pending = true;
      await navigator.share(data);
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
  } finally {
    request.pending = false;
  }
  if (request !== latest) return;
  status.textContent = "Bitte kopieren";
  copy.focus();
};

dialog.onclose = resetShareAction;

export function showShare({ date, answers, score, fingerprint }: Result) {
  resetShareAction();
  const totals = `${score}P · ${answers.length}W · ${countIsograms(answers)}I`;
  dots.textContent = formatFingerprint(fingerprint);
  preview.replaceChildren(
    link,
    `\n${germanDate(date)}\n${totals}\n🐾\n\n`,
    dots,
  );
  preview.hidden = false;
  manual.hidden = true;
  dialog.showModal();
  preview.scrollTop = 0;
}
