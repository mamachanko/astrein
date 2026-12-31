// WebKit won't start a selection inside a native button. Text controls
// use ordinary text with button semantics and the same activation keys.
export class TextButton extends HTMLElement {
  connectedCallback() {
    this.role = "button";
    this.disabled = this.hasAttribute("disabled");
    this.onkeydown = (event) => {
      if (event.key === " " || event.key === "Enter") event.preventDefault();
      if (event.key === "Enter") this.click();
    };
    this.onkeyup = (event) => {
      if (event.key === " ") this.click();
    };
  }

  get disabled() {
    return this.hasAttribute("disabled");
  }

  set disabled(disabled: boolean) {
    this.toggleAttribute("disabled", disabled);
    this.ariaDisabled = String(disabled);
    this.tabIndex = disabled ? -1 : 0;
  }
}
customElements.define("text-button", TextButton);

export function textButton(label: string) {
  const button = new TextButton();
  button.textContent = label;
  return button;
}

// Native rich copy would carry the lookup URL or the transparent ink
// of the text laid over drawn letters. Only intervene on the user's Copy.
document.addEventListener("copy", (event) => {
  const selection = getSelection();
  if (!event.clipboardData || !selection || selection.isCollapsed) return;
  for (const element of document.querySelectorAll(
    "#wordmark, a:has(.isogram), .draft-text, .feedback span",
  )) {
    if (!selection.containsNode(element, true)) continue;
    event.clipboardData.setData("text/plain", selection.toString());
    event.preventDefault();
    return;
  }
});

function selectionEndpoints() {
  const selection = getSelection();
  if (!selection || selection.isCollapsed) return;
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  return { anchorNode, anchorOffset, focusNode, focusOffset };
}

function selectedSince(before: ReturnType<typeof selectionEndpoints>) {
  const after = selectionEndpoints();
  if (!after) return false;
  return (
    after.anchorNode !== before?.anchorNode ||
    after.anchorOffset !== before.anchorOffset ||
    after.focusNode !== before.focusNode ||
    after.focusOffset !== before.focusOffset
  );
}

let suppressPointerClick = false;
document.addEventListener("pointerdown", (press) => {
  if (
    press.button !== 0 ||
    !press.isPrimary ||
    !(press.target instanceof Element)
  )
    return;
  suppressPointerClick = false;
  const control = press.target.closest(
    "text-button, summary, a, .comparison-header",
  );
  if (!control) return;
  // A mouse drag over selected text can drag the old range instead of
  // selecting it again. Leave Shift extensions and touch handles alone.
  const selection = getSelection();
  if (
    press.pointerType === "mouse" &&
    !press.shiftKey &&
    selection?.containsNode(control, true)
  )
    selection.removeAllRanges();
  const before = selectionEndpoints();
  const events = new AbortController();
  const options = { signal: events.signal };
  const restore = allowLinkSelection(control);
  function release() {
    events.abort();
    restore?.();
  }
  window.addEventListener(
    "pointerup",
    (event) => {
      if (event.pointerId !== press.pointerId) return;
      // Some browsers still synthesize a click after a long touch.
      suppressPointerClick =
        (press.pointerType === "touch" &&
          event.timeStamp - press.timeStamp >= 500) ||
        selectedSince(before);
      release();
    },
    options,
  );
  window.addEventListener("pointercancel", release, options);
  window.addEventListener("blur", release, options);
});

document.addEventListener(
  "click",
  (event) => {
    if (!(event.target instanceof Element)) return;
    if (
      event.target.closest("text-button[disabled]") ||
      (event.detail && suppressPointerClick)
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  true,
);

// A link's default drag is its URL. Let the browser start a normal text
// selection instead, restoring the destination before click activation.
function allowLinkSelection(link: Element) {
  if (!(link instanceof HTMLAnchorElement)) return;
  const href = link.getAttribute("href");
  if (!href) return;
  link.removeAttribute("href");
  return () => link.setAttribute("href", href);
}

// Hold a notice from the start of a press through any selection adjustments.
// Replacing the notice cancels both its timer and its listeners.
export function dismissAfter(
  text: HTMLElement,
  delay: number,
  dismiss: () => void,
) {
  const events = new AbortController();
  const options = { signal: events.signal };
  let pressed = false;
  let timeout: number | undefined;
  function update() {
    const selection = getSelection();
    const held =
      pressed ||
      (selection &&
        !selection.isCollapsed &&
        selection.containsNode(text, true));
    if (held) {
      // Stop flying points and fading feedback while they are being read.
      for (const animation of text.getAnimations?.() ?? []) animation.cancel();
      window.clearTimeout(timeout);
      timeout = undefined;
    } else if (timeout === undefined) {
      timeout = window.setTimeout(() => {
        events.abort();
        dismiss();
      }, delay);
    }
  }
  text.addEventListener(
    "pointerdown",
    () => {
      pressed = true;
      update();
    },
    options,
  );
  function release() {
    pressed = false;
    update();
  }
  document.addEventListener("pointerup", release, options);
  document.addEventListener("pointercancel", release, options);
  window.addEventListener("blur", release, options);
  document.addEventListener("selectionchange", update, options);
  update();
  return () => {
    events.abort();
    window.clearTimeout(timeout);
  };
}
