const rapid = 350;
const armedFor = 700;

/** After two rapid taps the button offers to clear the draft with a third. */
export function setupBackspace(
  button: HTMLButtonElement,
  row: HTMLElement,
  erase: () => number,
  clear: () => void,
) {
  let taps = 0;
  let last = 0;
  let armed = false;
  let expiry: number | undefined;

  function arm(on: boolean) {
    armed = on;
    button.classList.toggle("armed", on);
    button.ariaLabel = on
      ? "Ganzes Wort löschen"
      : "Letzten Buchstaben löschen";
  }

  function reset() {
    window.clearTimeout(expiry);
    taps = 0;
    arm(false);
  }

  function press() {
    if (armed) return clear();
    const now = performance.now();
    const count = now - last < rapid ? taps + 1 : 1;
    const left = erase();
    // Erasing edits the draft, which resets the count.
    taps = count;
    last = now;
    if (taps < 2 || left < 2) return;
    arm(true);
    expiry = window.setTimeout(reset, armedFor);
  }

  button.onclick = press;
  // Rapid taps can outlast the word and land on the row behind the disabled
  // button. Handle both here so Safari never sees a double tap to zoom.
  row.addEventListener("touchend", (event) => {
    if (event.target !== button && event.target !== row) return;
    if (!event.cancelable) return;
    event.preventDefault();
    const { clientX, clientY } = event.changedTouches[0];
    if (
      event.target === button &&
      document.elementFromPoint(clientX, clientY) === button
    )
      press();
  });

  return reset;
}
