import noticeURL from "../corpus/CREDITS.txt?url&no-inline";
import sources from "../corpus/sources.json" with { type: "json" };
import wordmark from "./wordmark.svg";

const heading = document.querySelector("h1");
if (heading) {
  const logo = new Image();
  logo.alt = heading.textContent;
  logo.src = wordmark;
  heading.replaceChildren(logo);
}

const list = document.querySelector("#sources");
for (const source of Object.values(sources)) {
  const paragraph = document.createElement("p");
  const link = document.createElement("a");
  link.textContent = source.name;
  link.href = source.url;
  paragraph.append(link, " ", source.notice);
  list?.append(paragraph);
}

const notices = document.querySelector<HTMLAnchorElement>("#notices");
if (notices) notices.href = noticeURL;
