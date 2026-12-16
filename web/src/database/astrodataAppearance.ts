import { getPaperToneColors } from "../shell/appearance";

// The frame already loads the common ink and paper tokens. Add the shared
// Snow overrides inside that document so existing nodes repaint in place.
const snowDeclarations = Object.entries(getPaperToneColors("snow")).map(([role, color]) => {
  const token = role.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  return `--xy-${token}: ${color};`;
}).join("\n");

export const astrodataSnowCss = `:root[data-theme="paper"][data-xuanyu-tone="snow"] {\n${snowDeclarations}\n}`;
