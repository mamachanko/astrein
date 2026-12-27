// The winning points reach the bar before anything leaves.
const winningWordHold = 1300;
const duration = 900;
const effects = ["Blende", "Fallen", "Fächer", "Welle", "Stapel", "Seite"];

interface Finish {
  main: HTMLElement;
  title: HTMLElement;
  board: HTMLFieldSetElement;
  progress: HTMLElement;
  draft: HTMLElement;
  actions: HTMLElement;
  finish: HTMLElement;
  results: HTMLElement;
}

export function playFinish({
  main,
  title,
  board,
  progress,
  draft,
  actions,
  finish,
  results,
}: Finish) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches || !board.animate) return;
  main.classList.add("finishing");
  const effect = effects[Math.floor(Math.random() * effects.length)];
  const animations: Animation[] = [];
  function move(
    node: HTMLElement,
    frames: Keyframe[],
    start: number,
    span: number,
    easing = "cubic-bezier(.2,0,0,1)",
    wait = winningWordHold,
  ) {
    animations.push(
      node.animate(frames, {
        delay: wait + start * duration,
        duration: span * duration,
        easing,
        fill: "both",
      }),
    );
  }

  const fade = [{ opacity: 1 }, { opacity: 0 }];
  move(actions, fade, 0, 0.18, undefined, 0);
  move(draft, fade, 0, 0.25);
  if (progress.parentElement) move(progress.parentElement, fade, 0, 0.25);

  const bounds = main.getBoundingClientRect();
  const bar = progress.getBoundingClientRect();
  const area = board.getBoundingClientRect();
  // Follow the reference's stagger in screen order, even after a shuffle.
  const tiles = [...board.querySelectorAll("button")].sort(
    (a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft,
  );
  const start = "translate(-50%, -50%)";
  for (const [i, tile] of tiles.entries()) {
    const face = tile.getBoundingClientRect();
    const x = face.x + face.width / 2;
    const y = face.y + face.height / 2;
    const dx = area.x + area.width / 2 - x;
    const dy = area.y + area.height / 2 - y;
    const side = Math.sign(-Math.round(dx)) || (i === 3 ? -1 : 1);
    const staggerIndex = [5, 6, 4, 3, 1, 2, 0][i];
    const drop = bounds.bottom - y + face.height;
    const origin = { transform: start, opacity: 1 };
    switch (effect) {
      case "Fallen":
        move(
          tile,
          [
            origin,
            {
              transform: `${start} translate(${side * 18}px, ${drop}px) rotate(${side * (14 + staggerIndex * 3)}deg)`,
            },
          ],
          0.11 + staggerIndex * 0.035,
          0.54,
          "cubic-bezier(.4,0,.81,.47)",
        );
        break;
      case "Fächer":
        move(
          tile,
          [
            origin,
            {
              transform: `${start} translate(${bar.x + bar.width / 2 - x}px, ${bar.bottom - y}px) scale(.09)`,
              opacity: 0,
            },
          ],
          0.1 + (6 - staggerIndex) * 0.045,
          0.48,
          "cubic-bezier(.5,0,.4,1)",
        );
        break;
      case "Welle":
        move(
          tile,
          [
            origin,
            {
              transform: `${start} perspective(520px) rotateX(-88deg) translateY(28px)`,
              opacity: 0,
            },
          ],
          0.12 + (6 - staggerIndex) * 0.057,
          0.3,
          "ease-in",
        );
        break;
      case "Stapel":
        move(
          tile,
          [
            origin,
            {
              transform: `${start} translate(${dx}px, ${dy + staggerIndex * 3}px) rotate(${side * staggerIndex}deg)`,
              offset: 0.56,
            },
            {
              transform: `${start} translate(${dx}px, ${drop}px) rotate(${side * 10}deg)`,
            },
          ],
          0.1,
          0.69,
          "cubic-bezier(.5,0,.62,.9)",
        );
        break;
      case "Seite":
        move(
          tile,
          [
            origin,
            {
              transform: `${start} translateX(-${bounds.width}px)`,
              opacity: 0,
            },
          ],
          0.201 - (dx / area.width) * 0.324,
          0.44,
          "ease-in",
        );
        break;
      case "Blende":
        move(tile, fade, 0.18, 0.44);
    }
  }

  const blend = effect === "Blende";
  const reveal = [
    { opacity: 0, transform: blend ? "none" : "translateY(9px)" },
    { opacity: 1, transform: "none" },
  ];
  results.inert = true;
  // Every tile has left by now, whichever effect was drawn.
  move(finish, reveal, blend ? 0.62 : 0.86, 0.45);

  const listeners = new AbortController();
  function done() {
    if (listeners.signal.aborted) return;
    listeners.abort();
    main.classList.remove("finishing");
    results.inert = false;
    for (const animation of animations) animation.cancel();
  }
  reducedMotion.addEventListener("change", done, { signal: listeners.signal });
  window.addEventListener("resize", done, { signal: listeners.signal });
  // Landscape moves the header. Slide the logo and the dog, which scale differently.
  const images = [...title.querySelectorAll("img")];
  Promise.all(animations.map((a) => a.finished)).then(() => {
    const before = images.map((image) => image.getBoundingClientRect());
    done();
    for (const [i, image] of images.entries()) {
      const from = before[i];
      const to = image.getBoundingClientRect();
      const x = from.x + from.width / 2 - (to.x + to.width / 2);
      const y = from.y + from.height / 2 - (to.y + to.height / 2);
      const scale = from.width / to.width;
      if (!x && !y && scale === 1) continue;
      image.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(${scale})` },
          { transform: "none" },
        ],
        { duration: 300, easing: "cubic-bezier(.2,0,0,1)" },
      );
    }
  }, done);
}
