import { isIsogram, type Round } from "../../rules/round.ts";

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
  reply: HTMLButtonElement,
  text: HTMLElement,
) {
  let timeout: number | undefined;

  function dismiss() {
    window.clearTimeout(timeout);
    if (reply === document.activeElement) portrait.focus();
    reply.inert = true;
    title.inert = false;
    portrait.ariaExpanded = "false";
  }

  function say(line: string) {
    window.clearTimeout(timeout);
    text.textContent = line;
    reply.ariaLabel = `${line} · Schließen`;
    title.inert = true;
    reply.inert = false;
    portrait.ariaExpanded = "true";
    timeout = window.setTimeout(dismiss, 2100);
  }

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
  reply.onclick = dismiss;

  function react(result: ReturnType<Round["submit"]>, center: string) {
    switch (result) {
      case "too-short":
        return say("Vier Buchstaben, bitte!");
      case "missing-center":
        return say(`Psst! Da fehlt das ${center}.`);
      case "duplicate":
        return say("Schon erschnüffelt!");
      case "unknown":
        return say("Das kenn ich ja gar nicht!");
    }
    if (typeof result === "object" && isIsogram(result.word))
      say("Alle sieben! Wuff!");
    else dismiss();
  }

  return { dismiss, react };
}
