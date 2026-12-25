import qrcode from "qrcode-generator";
import { countIsograms } from "../../rules/round.ts";
import {
  type Spielzettel,
  validateSpielzettel,
} from "../../rules/spielzettel.ts";
import { spielzettelUrl } from "./spielzettel-url.ts";
import { element, germanDate } from "./view.ts";

const ink = "#193898";
const paper = "#fffef9";
const pitch = 12;

function drawPortrait(
  ctx: CanvasRenderingContext2D,
  dog: HTMLImageElement,
  radius: number,
) {
  const tile = element<HTMLTemplateElement>("#tile");
  const hex = new Path2D(element(".hex", tile.content).getAttribute("d") ?? "");
  const scale = (0.88 * radius) / 58;
  ctx.scale(scale, scale);
  ctx.strokeStyle = ctx.fillStyle = ink;
  ctx.lineWidth = 3.2;
  ctx.translate(0, 2);
  ctx.fill(hex);
  ctx.stroke(hex);
  ctx.translate(0, -4);
  ctx.fillStyle = paper;
  ctx.fill(hex);
  ctx.stroke(hex);
  ctx.drawImage(dog, -43, -42, 86, 86);
}

function drawCode(
  ctx: CanvasRenderingContext2D,
  code: ReturnType<typeof qrcode>,
  dog: HTMLImageElement,
) {
  const n = code.getModuleCount();
  const side = (n + 8) * pitch;
  const radius = (0.35 * n) / 2;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, side, side);
  ctx.fillStyle = ink;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (!code.isDark(row, col)) continue;
      // Clear any cell touching the hexagon, measured from its nearest edge.
      const dx = Math.max(0, Math.abs(col + 0.5 - n / 2) - 0.5);
      const dy = Math.max(0, Math.abs(row + 0.5 - n / 2) - 0.5);
      if (dy < 0.88 * radius && dx + 0.55 * dy < radius) continue;
      const x = (col + 4) * pitch;
      const y = (row + 4) * pitch;
      const finder =
        (col < 8 && (row < 8 || row >= n - 8)) || (col >= n - 8 && row < 8);
      if (finder) ctx.fillRect(x, y, pitch, pitch);
      else {
        ctx.beginPath();
        ctx.roundRect(x, y, pitch, pitch, pitch * 0.18);
        ctx.fill();
      }
    }
  }
  ctx.translate(side / 2, side / 2);
  drawPortrait(ctx, dog, radius * pitch);
}

export async function printSpielzettel(record: Spielzettel) {
  const result = validateSpielzettel(record);
  if (!result) throw new Error("Invalid Spielzettel");
  const mark = element<HTMLImageElement>("#help img");
  const dog = element<HTMLImageElement>("#roswitha img");
  const [url] = await Promise.all([
    spielzettelUrl(record, location.href),
    mark.decode(),
    dog.decode(),
  ]);
  const code = qrcode(0, "H");
  code.addData(url);
  code.make();

  // Lay out the paper in 600 units, but paint modules on the pixel grid.
  const canvas = document.createElement("canvas");
  const side = (code.getModuleCount() + 8) * pitch;
  const margin = Math.round(side / 29);
  canvas.width = side + 2 * margin;
  const scale = canvas.width / 600;
  const cut = 147 + side / scale;
  canvas.height = Math.round((cut + 196) * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot draw Spielzettel");
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.roundRect(16, 16, 568, cut + 164, 26);
  ctx.fill();
  ctx.drawImage(mark, 129, 32, 342, 98);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, margin, Math.round(137 * scale));
  drawCode(ctx, code, dog);
  ctx.restore();

  ctx.translate(0, cut);
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.lineTo(554, 0);
  ctx.stroke();
  for (const x of [16, 584]) {
    ctx.beginPath();
    ctx.arc(x, 0, 17, 0, 2 * Math.PI);
    ctx.fill();
  }
  const words = record.answers.length;
  const isograms = countIsograms(result.answers);
  const totals = [
    [result.score, "Punkte"],
    [words, words === 1 ? "Wort" : "Wörter"],
    [isograms, isograms === 1 ? "Isogramm" : "Isogramme"],
  ] as const;
  ctx.textAlign = "center";
  for (const [i, [value, label]] of totals.entries()) {
    const x = 120 + 180 * i;
    ctx.font = "790 59px system-ui, sans-serif";
    ctx.fillText(String(value), x, 71, 150);
    ctx.font = "630 25px system-ui, sans-serif";
    ctx.fillText(label, x, 105, 168);
  }
  ctx.fillStyle = "#bcc9ed";
  for (const x of [210, 390]) ctx.fillRect(x - 1.25, 28, 2.5, 73);
  const date = germanDate(record.date);
  ctx.fillStyle = ink;
  ctx.font = "580 29px system-ui, sans-serif";
  ctx.fillText(date, 300, 157, 260);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Cannot encode Spielzettel");
  const file = new File([blob], `Astrein-${record.date}.png`, {
    type: blob.type,
  });
  const alt = [
    "Astrein",
    date,
    ...totals.map((column) => column.join(" ")),
  ].join(", ");
  return { file, alt };
}
