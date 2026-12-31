import { isIsogram, type Round } from "../../rules/round.ts";
import { dismissAfter } from "./selection.ts";

const greetings = [
  "Na, du?",
  "Ja, ich hör dich.",
  "Hinterm Ohr, bitte.",
  "Das war die Nase.",
  "Kraulen geht anders.",
  "Ich bin kein Buchstabe.",
  "Sieben Tasten und du triffst den Hund.",
];

const comebacks = [
  "Du suchst ein Wort? AUS.",
  "Soll ich mal zurückstupsen?",
  "Sitz. Bleib. Finger weg.",
  "Dein Finger braucht Auslauf.",
  "Ich melde dich der Hundeschule.",
  "Ab jetzt kostet’s Wurst.",
  "Du stehst auf meiner Bellliste.",
  "Ich weiß, wo deine Schuhe stehen.",
];

export function setupRoswitha(
  title: HTMLElement,
  portrait: HTMLButtonElement,
  reply: HTMLElement,
  text: HTMLElement,
) {
  let cancelDismissal: (() => void) | undefined;
  let accept: (() => void) | undefined;

  function dismiss() {
    cancelDismissal?.();
    accept = undefined;
    if (reply === document.activeElement) portrait.focus();
    reply.inert = true;
    title.inert = false;
    portrait.ariaExpanded = "false";
  }

  function show(line: string, hint: string, action?: () => void) {
    cancelDismissal?.();
    accept = action;
    text.textContent = line;
    reply.ariaLabel = `${line} · ${hint}`;
    reply.classList.toggle("offer", Boolean(action));
    const focused = title === document.activeElement;
    reply.inert = false;
    if (focused) reply.focus();
    title.inert = true;
    portrait.ariaExpanded = "true";
    // An offer hides the way to the help, so it leaves too, only later.
    cancelDismissal = dismissAfter(reply, action ? 10000 : 2100, dismiss);
  }

  const say = (line: string) => show(line, "Schließen");
  const offer = (line: string, hint: string, action: () => void) =>
    show(line, hint, action);

  let lastTap = -Infinity;
  let taps = 0;
  portrait.onclick = () => {
    const now = performance.now();
    if (now - lastTap >= 3000) taps = 0;
    lastTap = now;
    say(
      greetings[taps] ??
        comebacks[(taps - greetings.length) % comebacks.length],
    );
    taps++;
  };
  reply.onclick = () => {
    const action = accept;
    dismiss();
    action?.();
  };

  function react(result: ReturnType<Round["submit"]>, center: string) {
    switch (result) {
      case "too-short":
        return say("Vier Buchstaben, bitte!");
      case "missing-center":
        return say(`Psst! Da fehlt das ${center}.`);
      case "duplicate":
        return say("Schon erschnüffelt!");
    }
    if (typeof result === "object" && isIsogram(result.word))
      say("Alle sieben! Wuff!");
    else dismiss();
  }

  function dismissOffer() {
    if (accept) dismiss();
  }

  return { dismiss, dismissOffer, react, offer };
}
