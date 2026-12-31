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

// A drag may still end in a click. Compare the endpoints at release,
// before a tap's default focus change adjusts an existing selection.
function selection() {
  const range = getSelection();
  if (!range || range.isCollapsed) return;
  return [
    range.anchorNode,
    range.anchorOffset,
    range.focusNode,
    range.focusOffset,
  ];
}

let selecting = false;
document.addEventListener("pointerdown", (press) => {
  if (
    press.button !== 0 ||
    !press.isPrimary ||
    !(press.target instanceof Element)
  )
    return;
  selecting = false;
  const control = press.target.closest(
    "text-button, summary, a, .comparison-header",
  );
  if (!control) return;
  const before = selection();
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
      const after = selection();
      // Some browsers still synthesize a click after a long touch.
      selecting =
        (press.pointerType === "touch" &&
          event.timeStamp - press.timeStamp >= 500) ||
        Boolean(after?.some((part, index) => part !== before?.[index]));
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
      (event.detail && selecting)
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
