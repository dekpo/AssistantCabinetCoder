/**
 * `npm run stub`: starts the stub gateway for a demonstration.
 *
 *   npm run stub -- --mode ok|version-mismatch|off|key-needed|oversize|redirect|small-model|newer-server
 *                   (or, since Lot P2r, reasoning-server)
 *                   [--port 8099] [--key SECRET] [--https FOLDER]
 *
 * With `--https FOLDER` the stub speaks HTTPS with a throw-away authority and writes the public
 * authority file to `FOLDER/ca.pem` (the certificate names are localhost and 127.0.0.1).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { createAuthority, issueServerCertificate } from "../support/pki";
import {
  STUB_IDE_MAX_BODY_BYTES,
  STUB_MODES,
  startStub,
  type StubMode,
  type StubOptions,
} from "./stub";

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      mode: { type: "string", default: "ok" },
      port: { type: "string", default: "8099" },
      key: { type: "string" },
      https: { type: "string" },
    },
  });
  const mode = values.mode as StubMode;
  if (!STUB_MODES.includes(mode)) {
    throw new Error(`Unknown mode "${mode}". Modes: ${STUB_MODES.join(", ")}.`);
  }
  // One console line per chat request and per answer's end: the request's number, the stub's own
  // scenario and code names, the model and counts. Never a message, a tool name or an argument.
  const options: StubOptions = {
    mode,
    // A person needs time to click Stop: 12 steps of 5 seconds give a minute (AGENTS.md).
    loopStepMs: 5000,
    // Lot P1: a stop before the first word needs a window of 20 to 30 seconds (AGENTS.md).
    slowFirstByteMs: 30000,
    // Lot P2a: a request with real pictures is read whole, up to the contract's body ceiling.
    maxBodyBytes: STUB_IDE_MAX_BODY_BYTES,
    onChat: (event) => {
      const time = new Date().toISOString().slice(11, 19);
      const what = `scenario=${event.scenario}${event.code !== undefined ? ` code=${event.code}` : ""}`;
      const end =
        event.phase === "end" ? ` ms=${event.ms ?? 0} complete=${String(event.complete)}` : "";
      // Lot P2a: the count of image parts and their decoded bytes, never the bytes themselves.
      const images =
        event.images === undefined ? "" : ` images=${event.images} image_bytes=${event.imageBytes}`;
      console.log(
        `${time} chat#${event.id} ${event.phase} ${what} model=${event.model ?? "-"} tools=${event.tools}${images}${end}`,
      );
    },
  };
  if (values.key !== undefined) {
    options.requireKey = values.key;
  }
  let authorityFile: string | undefined;
  if (values.https !== undefined) {
    const authority = createAuthority();
    const server = issueServerCertificate(authority, { dns: ["localhost"], ips: ["127.0.0.1"] });
    options.tls = { key: server.keyPem, cert: server.certPem };
    mkdirSync(values.https, { recursive: true });
    authorityFile = path.join(values.https, "ca.pem");
    writeFileSync(authorityFile, authority.certPem);
  }
  const stub = await startStub(options, Number(values.port));
  console.log(`Stub gateway listening on ${stub.url} (mode: ${mode}).`);
  if (authorityFile !== undefined) {
    console.log(`Authority file written to: ${authorityFile}`);
  }
  if (values.key !== undefined) {
    console.log("A bearer key is required on /ide/ requests.");
  }
  console.log("Press Ctrl+C to stop.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
