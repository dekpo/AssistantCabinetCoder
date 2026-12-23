/**
 * Lot P8e (D-099): the encodings of a text file. Pure: bytes in, text and the encoding's name out.
 *
 * A file is read as UTF-8 first, as before. Only when the host allows it (the editor's adapter; the
 * tests and the bench keep the strict rule), a file that starts with a UTF-16 byte order mark is
 * read as UTF-16, and a file whose bytes are not UTF-8 is read in the fallback encoding, Windows-1252
 * (what Excel's CSV exports and old Western sources are written in), provided it holds no control
 * byte of a binary file. The encoding's name is the editor's own (`TextDocument.encoding`), so that
 * an edit is written back in the same encoding by the editor, and never turned into UTF-8 in
 * silence. A character the file's encoding cannot hold is found before anything is written.
 */

/** The encodings the panel reads and writes back, in the editor's own names. */
export const TEXT_ENCODINGS = ["utf8", "utf8bom", "utf16le", "utf16be", "windows1252"] as const;
export type TextEncoding = (typeof TEXT_ENCODINGS)[number];

/** The encoding read when the bytes are not UTF-8 (only one today). */
export type FallbackEncoding = "windows1252";

export interface DecodedText {
  text: string;
  encoding: TextEncoding;
}

/** How many first bytes are checked for a NUL byte, the sign of a binary file. */
const BINARY_PROBE_BYTES = 8192;

/**
 * The characters of Windows-1252's bytes 0x80 to 0x9F, by their code (0 where the byte is not
 * defined); the bytes 0xA0 to 0xFF are the same codes as the bytes themselves.
 */
const WINDOWS_1252_HIGH: readonly number[] = [
  0x20ac, 0, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
  0, 0x017d, 0, 0, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161,
  0x203a, 0x0153, 0, 0x017e, 0x0178,
];

/** The control bytes a text file may hold: tab, line feed, form feed, return, DOS end, escape. */
const TEXT_CONTROLS = new Set([0x09, 0x0a, 0x0c, 0x0d, 0x1a, 0x1b]);

function startsWith(bytes: Uint8Array, mark: readonly number[]): boolean {
  return mark.every((byte, index) => bytes[index] === byte);
}

function strictUtf8(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** UTF-16 after its mark, big-endian turned little-endian first; a lone half is not text. */
function utf16(bytes: Uint8Array, bigEndian: boolean): string | undefined {
  const body = bytes.subarray(2);
  if (body.length % 2 !== 0) {
    return undefined;
  }
  const swapped = new Uint8Array(body.length);
  for (let at = 0; at < body.length; at += 2) {
    swapped[at] = bigEndian ? (body[at + 1] ?? 0) : (body[at] ?? 0);
    swapped[at + 1] = bigEndian ? (body[at] ?? 0) : (body[at + 1] ?? 0);
  }
  try {
    return new TextDecoder("utf-16le", { fatal: true, ignoreBOM: true }).decode(swapped);
  } catch {
    return undefined;
  }
}

/** Windows-1252, refused when a byte is not defined there or is a control byte of a binary file. */
function windows1252(bytes: Uint8Array): string | undefined {
  const codes: number[] = [];
  let text = "";
  for (const byte of bytes) {
    let code = byte;
    if (byte < 0x20 || byte === 0x7f) {
      if (!TEXT_CONTROLS.has(byte)) {
        return undefined;
      }
    } else if (byte >= 0x80 && byte <= 0x9f) {
      code = WINDOWS_1252_HIGH[byte - 0x80] ?? 0;
      if (code === 0) {
        return undefined;
      }
    }
    codes.push(code);
    if (codes.length === 4096) {
      text += String.fromCharCode(...codes);
      codes.length = 0;
    }
  }
  return text + String.fromCharCode(...codes);
}

/**
 * The text of a file and its encoding, `undefined` when it is not text. `others` false is the strict
 * rule of before (UTF-8 only, a NUL byte in the first bytes is binary); true adds UTF-16 with its
 * mark and the fallback, when one is given.
 */
export function decodeBytes(
  bytes: Uint8Array,
  others = false,
  fallback?: FallbackEncoding,
): DecodedText | undefined {
  if (others && startsWith(bytes, [0xff, 0xfe])) {
    const text = utf16(bytes, false);
    return text === undefined ? undefined : { text, encoding: "utf16le" };
  }
  if (others && startsWith(bytes, [0xfe, 0xff])) {
    const text = utf16(bytes, true);
    return text === undefined ? undefined : { text, encoding: "utf16be" };
  }
  if (bytes.subarray(0, BINARY_PROBE_BYTES).includes(0)) {
    return undefined;
  }
  const text = strictUtf8(bytes);
  if (text !== undefined) {
    return { text, encoding: startsWith(bytes, [0xef, 0xbb, 0xbf]) ? "utf8bom" : "utf8" };
  }
  if (others && fallback === "windows1252") {
    const legacy = windows1252(bytes);
    return legacy === undefined ? undefined : { text: legacy, encoding: "windows1252" };
  }
  return undefined;
}

/** Whether Windows-1252 holds a character, by its code. */
function inWindows1252(code: number): boolean {
  if (code < 0x80) {
    return code >= 0x20 || code === 0x7f || TEXT_CONTROLS.has(code);
  }
  if (code >= 0xa0 && code <= 0xff) {
    return true;
  }
  return code !== 0 && WINDOWS_1252_HIGH.includes(code);
}

/** An encoding as people write it, for a sentence. */
export function encodingName(encoding: TextEncoding): string {
  const names: Record<TextEncoding, string> = {
    utf8: "UTF-8",
    utf8bom: "UTF-8 with BOM",
    utf16le: "UTF-16 LE",
    utf16be: "UTF-16 BE",
    windows1252: "Windows-1252",
  };
  return names[encoding];
}

/** The most characters `unwritable` names. */
export const MAX_UNWRITABLE = 5;

/**
 * The characters of a text that an encoding cannot hold, each once, in their order, at most
 * `MAX_UNWRITABLE`; empty when the text can be written. The Unicode encodings hold every character.
 */
export function unwritable(text: string, encoding: TextEncoding): string[] {
  if (encoding !== "windows1252") {
    return [];
  }
  const found: string[] = [];
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (!inWindows1252(code) && !found.includes(character)) {
      found.push(character);
      if (found.length === MAX_UNWRITABLE) {
        break;
      }
    }
  }
  return found;
}

/**
 * The fallback the editor's setting `files.encoding` allows: Windows-1252 when the user's encoding
 * is UTF-8 (the editor's default), Windows-1252 or ISO 8859-1 (whose letters Windows-1252 holds);
 * none when it names another encoding, which Windows-1252 would read wrong. Not used yet (D-099): the
 * adapter does not read that setting until the owner allows one more read of the editor's settings.
 */
export function fallbackFor(setting: unknown): FallbackEncoding | undefined {
  if (setting === undefined || setting === null || setting === "") {
    return "windows1252";
  }
  return ["utf8", "utf8bom", "windows1252", "iso88591"].includes(String(setting))
    ? "windows1252"
    : undefined;
}
