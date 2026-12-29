// PROTOTYPE. The real finish screen with past puzzles, on /?variant=1&puzzle=0.
import { answerPoints, isIsogram, type ResultAnswer } from "../rules/round.ts";
import { showFinish } from "./round/finish-result.ts";
import examples from "./round/isogram-examples.prototype.json" with {
  type: "json",
};
import { marks, type Variant, variants } from "./round/isogram-variants.ts";
import { element } from "./round/view.ts";

const params = new URLSearchParams(location.search);
const keys = Object.keys(variants).map(Number) as Variant[];
let variant = keys.find((key) => key === Number(params.get("variant"))) ?? 1;
const puzzle = Number(params.get("puzzle") ?? 3) || 0;

const answers = (words: string[]): ResultAnswer[] =>
  words.map((word) => ({
    word,
    points: answerPoints(word),
    isogram: isIsogram(word),
  }));

const bar = document.createElement("div");
bar.id = "prototype-bar";
const choices = keys.map((key) => {
  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = marks[key];
  button.append(variants[key]);
  button.onclick = () => {
    variant = key;
    draw();
  };
  bar.append(button);
  return button;
});
window.addEventListener("keydown", ({ key }) => {
  const by = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  if (by)
    choices[
      (keys.indexOf(variant) + by + choices.length) % choices.length
    ].click();
});

function draw() {
  const example = examples[puzzle];
  for (const [i, choice] of choices.entries())
    choice.ariaPressed = String(keys[i] === variant);
  const query = new URLSearchParams({
    variant: String(variant),
    puzzle: String(puzzle),
  });
  try {
    history.replaceState(null, "", `?${query}`);
  } catch {
    // The copy embedded in a chat has no address of its own.
  }
  // showFinish runs once in the game. Put back the button it moves.
  bar.after(element("#today"));
  showFinish({
    answers: answers(example.played),
    optimal: answers(example.optimal),
    record: {
      center: example.center,
      details: {
        minutes: 6,
        events: `M${"A".repeat(3)}R${"A".repeat(example.played.length - 3)}`,
      },
    },
    prototype: { variant, isograms: example.isograms },
  });
  // The question is about the open card, so start there.
  element<HTMLButtonElement>(".comparison-toggle").click();
}

element("main").classList.add("finished");
document.body.append(bar);
draw();
scrollTo(0, 0);
