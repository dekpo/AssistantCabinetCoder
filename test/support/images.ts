/**
 * Small image files for the tests of Lot P2a: the first bytes of each type the server accepts,
 * followed by a few bytes of filler. Only the first bytes are checked by the extension.
 */
export const SIGNATURES = {
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  jpeg: [0xff, 0xd8, 0xff, 0xe0],
  gif87: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61],
  gif89: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
  webp: [0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50],
} as const;

export function imageBytes(signature: readonly number[], filler = "image-bytes"): Buffer {
  return Buffer.concat([Buffer.from(signature), Buffer.from(filler, "utf8")]);
}

/** A small PNG-signed file as base64, as the webview posts a pasted image. */
export function pngBase64(filler = "image-bytes"): string {
  return imageBytes(SIGNATURES.png, filler).toString("base64");
}
