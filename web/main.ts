import wordmark from "./wordmark.svg";

const heading = document.querySelector("h1");
if (heading) {
  const logo = new Image();
  logo.alt = heading.textContent;
  logo.src = wordmark;
  heading.replaceChildren(logo);
}
