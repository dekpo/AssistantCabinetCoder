/**
 * The HTML page of the chat panel's webview and its Content Security Policy. Pure apart from the
 * nonce, so the policy is tested without the editor.
 * `default-src 'none'`; the one script only with a fresh nonce; styles, images and fonts only from
 * the webview's own source (the extension's `media` folder); nothing inline, nothing evaluated, no
 * network. The page holds no text: the script builds every element and receives its labels.
 * The panel's few icons are drawn here once, inside a hidden element, and the script copies them:
 * they take the theme's colour (`currentColor`) and need no file, font or address.
 */
import { randomBytes } from "node:crypto";

/**
 * The panel's icons, 16 by 16, drawn for this extension: one filled path each.
 * `send` an arrow up, `stop` a square, `new` a plus, `history` a clock, `back` an arrow left,
 * `delete` a bin.
 */
export const ICONS: Readonly<Record<string, string>> = {
  send: "M8 2.3 3.2 7.1l.9.9 3.3-3.3V13.6h1.2V4.7l3.3 3.3.9-.9z",
  stop: "M4 4h8v8H4z",
  new: "M7.4 2h1.2v5.4H14v1.2H8.6V14H7.4V8.6H2V7.4h5.4z",
  history:
    "M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 1.2a5.3 5.3 0 1 1 0 10.6 5.3 5.3 0 0 1 0-10.6zM7.4 4.2v4.2l2.9 2.1.7-1-2.4-1.7V4.2z",
  back: "M7.1 3.2 2.3 8l4.8 4.8.9-.9-3.3-3.3h8.9V7.4H4.7L8 4.1z",
  delete:
    "M6 1.8h4V3h3.2v1.2H2.8V3H6zM4 5h1.2v8h5.6V5H12v9.2H4zm2.2 1.2h1.1v5.6H6.2zm2.5 0h1.1v5.6H8.7z",
};

/**
 * The icons of the agent loop (Lot P0b), drawn the same way in a second hidden element:
 * `read` a page, `list` a folder, `search` a magnifier, `edit` a pencil, `tool` a circle (a tool
 * the extension does not know), `accept` a check mark, `reject` a cross, `diff` two panes.
 */
export const TOOL_ICONS: Readonly<Record<string, string>> = {
  read: "M3.5 1.5h6l3 3v10h-9zm1.2 1.2v10.6h6.6V5.2H8.8V2.7zm5.3.5v1.3h1.3zM6 7.4h4v1.1H6zm0 2.3h4v1.1H6z",
  list: "M1.5 3h4.3l1.4 1.5h7.3V13h-13zm1.2 1.2v7.6h10.6V5.7H6.7L5.3 4.2z",
  search:
    "M6.8 2a4.8 4.8 0 1 0 2.9 8.6l3.3 3.3.9-.9-3.3-3.3A4.8 4.8 0 0 0 6.8 2zm0 1.2a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z",
  edit: "M11.3 1.8l2.9 2.9-8.4 8.4-3.6.7.7-3.6zm0 1.7L4.1 10.7l-.3 1.5 1.5-.3 7.2-7.2z",
  tool: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm0 1.2a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6zM6.5 6.5h3v3h-3z",
  accept: "M13.2 4.2l.9.9-7.6 7.6L2 8.2l.9-.9 3.6 3.6z",
  reject: "M3.6 2.7 8 7.1l4.4-4.4.9.9L8.9 8l4.4 4.4-.9.9L8 8.9l-4.4 4.4-.9-.9L7.1 8 2.7 3.6z",
  diff: "M1.5 2.5h13v11h-13zm1.2 1.2v8.6h4.7V3.7zm5.9 0v8.6h4.7V3.7zM3.6 7.4h2.9v1.2H3.6zm5.9 0h1v-1h1.2v1h1v1.2h-1v1h-1.2v-1h-1z",
};

/**
 * The icons of code blocks (Lot P1), in a third hidden element: `copy` two overlapping sheets.
 * After a click the button shows the tools' `accept` check mark for a moment.
 */
export const CODE_ICONS: Readonly<Record<string, string>> = {
  copy: "M5.5 1.5h7.8v9.8H5.5zm1.2 1.2v7.4h5.4V2.7zM2.7 4.7h1.2v8.6h6.4v1.2H2.7z",
};

/**
 * The icons of images (Lot P2a), in a fourth hidden element: `attach` a paper clip (the attach
 * button), `image` a picture (the tool `view_image`, and an image whose bytes cannot be drawn).
 * Removing a waiting image uses the tools' `reject` cross.
 */
export const IMAGE_ICONS: Readonly<Record<string, string>> = {
  attach:
    "M11 4v6.5a3.5 3.5 0 0 1-7 0V3.5a2.5 2.5 0 0 1 5 0V10H8V3.5a1.5 1.5 0 0 0-3 0v7a2.5 2.5 0 0 0 5 0V4z",
  image:
    "M1.5 2.5h13v11h-13zm1.2 1.2v8.6h10.6V3.7zM4 11.2l2.8-3.8 2 2.4 1.4-1.4 2.6 2.8zM9.6 6a1 1 0 1 0 2 0 1 1 0 1 0-2 0z",
};

/**
 * The icons of the agent's modes (Lot P2t), in a fifth hidden element: `manual` a speech bubble
 * (it asks you), `edit` a pencil over a line, `plan` a checklist, `auto` a lightning bolt, and
 * `undo` an arrow turning back (the Undo of an applied edit).
 */
export const MODE_ICONS: Readonly<Record<string, string>> = {
  manual: "M2 2.5h12V11H7.5l-3 2.5V11H2zm1.2 1.2v6.1h2.5v1.3l1.6-1.3h5.5V3.7z",
  edit: "M10.8 1.6l2.6 2.6-7.2 7.2-3.3.7.7-3.3zM2 13.6h12v1.2H2z",
  plan: "M2 2.6h2.2v2.2H2zm4 .5h8v1.2H6zM2 6.9h2.2v2.2H2zm4 .5h8v1.2H6zm-4 3.8h2.2v2.2H2zm4 .5h8v1.2H6z",
  auto: "M9.6 1 3.2 9h4.1l-1 6L12.8 7H8.6z",
  undo: "M5.7 2.9 2 6.6l3.7 3.7.9-.9-2.2-2.2H10a2.6 2.6 0 0 1 0 5.2H7v1.2h3a3.8 3.8 0 0 0 0-7.6H4.4l2.2-2.2z",
};

/** The icon of the dictation (Lot P6b), in a sixth hidden element: `mic` a microphone on its stand. */
export const VOICE_ICONS: Readonly<Record<string, string>> = {
  mic: "M8 1.5a2.2 2.2 0 0 1 2.2 2.2v4a2.2 2.2 0 0 1-4.4 0v-4A2.2 2.2 0 0 1 8 1.5zm0 1.2a1 1 0 0 0-1 1v4a1 1 0 0 0 2 0v-4a1 1 0 0 0-1-1zM3.5 7.4h1.2a3.3 3.3 0 0 0 6.6 0h1.2a4.5 4.5 0 0 1-3.9 4.5v1.5h2v1.2H5.4v-1.2h2v-1.5A4.5 4.5 0 0 1 3.5 7.4z",
};

/**
 * The icons of reading aloud (Lot P8n, D-113), in a seventh hidden element: `speaker` a loudspeaker
 * with its waves (on), `speakerOff` the same with a cross (off).
 */
export const SPEAKER_ICONS: Readonly<Record<string, string>> = {
  speaker:
    "M2 6h2.5L8 3v10L4.5 10H2zm1.2 1.2v1.6h1.7l1.9 1.6V5.6L4.9 7.2zm7-1.9a3.8 3.8 0 0 1 0 5.4l-.85-.85a2.6 2.6 0 0 0 0-3.7zm1.7-1.7a6.2 6.2 0 0 1 0 8.8l-.85-.85a5 5 0 0 0 0-7.1z",
  speakerOff:
    "M2 6h2.5L8 3v10L4.5 10H2zm1.2 1.2v1.6h1.7l1.9 1.6V5.6L4.9 7.2zm7.4-.6.85-.85L13 7.3l1.55-1.55.85.85-1.55 1.55 1.55 1.55-.85.85L13 9l-1.55 1.55-.85-.85 1.55-1.55z",
};

function iconMarkup(icons: Readonly<Record<string, string>> = ICONS): string {
  return Object.entries(icons)
    .map(
      ([name, path]) =>
        `<svg data-icon="${name}" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="${path}"/></svg>`,
    )
    .join("");
}

export interface PageParts {
  /** `webview.cspSource`. */
  cspSource: string;
  nonce: string;
  /** `webview.asWebviewUri` of `media/panel.js` and `media/panel.css`, as strings. */
  scriptUri: string;
  styleUri: string;
}

/** A fresh nonce for one page (128 bits and more, base64 without padding). */
export function newNonce(): string {
  return randomBytes(18).toString("base64").replace(/[+/=]/g, "A");
}

export function contentSecurityPolicy(cspSource: string, nonce: string): string {
  return [
    "default-src 'none'",
    `style-src ${cspSource}`,
    `img-src ${cspSource}`,
    `font-src ${cspSource}`,
    `script-src 'nonce-${nonce}'`,
    // Lot P4b (finding F11 of `docs/SECURITY.md`): these two do not fall back to `default-src`.
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

function attribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function panelHtml(parts: PageParts): string {
  const policy = contentSecurityPolicy(parts.cspSource, parts.nonce);
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="UTF-8">',
    `<meta http-equiv="Content-Security-Policy" content="${attribute(policy)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `<link rel="stylesheet" href="${attribute(parts.styleUri)}">`,
    "</head>",
    "<body>",
    `<div id="icons" hidden>${iconMarkup()}</div>`,
    `<div id="tool-icons" hidden>${iconMarkup(TOOL_ICONS)}</div>`,
    `<div id="code-icons" hidden>${iconMarkup(CODE_ICONS)}</div>`,
    `<div id="image-icons" hidden>${iconMarkup(IMAGE_ICONS)}</div>`,
    `<div id="mode-icons" hidden>${iconMarkup(MODE_ICONS)}</div>`,
    `<div id="voice-icons" hidden>${iconMarkup(VOICE_ICONS)}</div>`,
    `<div id="speaker-icons" hidden>${iconMarkup(SPEAKER_ICONS)}</div>`,
    '<div id="app"></div>',
    `<script nonce="${attribute(parts.nonce)}" src="${attribute(parts.scriptUri)}"></script>`,
    "</body>",
    "</html>",
  ].join("\n");
}
