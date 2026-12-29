import type { Board } from "./daily.ts";

export type Credit = Readonly<{ name: string; url: string; notice: string }>;

export type GameData = Readonly<{
  corpus: readonly string[];
  pool: readonly Board[];
  sources: Readonly<Record<string, Credit>>;
  notices: string;
}>;
