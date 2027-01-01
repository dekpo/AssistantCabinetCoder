/**
 * `npm run stub`: starts the stub gateway for a demonstration.
 *
 *   npm run stub -- --mode ok|version-mismatch|off|key-needed|oversize|redirect|small-model|newer-server
 *                   (or, since Lot P2r, reasoning-server; since Lot P4a, range-server,
 *                   runtime-down, no-models; since Lot P4f, queue-server, status-server;
 *                   since Lot M4c, profiles-server; since Lot R8, also-first-server)
 *                   [--port 8099] [--key SECRET] [--https FOLDER] [--agents FILE]
 *                   [--memory-gb 16] (Lot R8: the memory `GET /health` names)
 *
 * Lot R8: the scenarios `desktop-first` and `stopped-for-desktop` give `retry_after_seconds` 25,
 * so that a person has 20 to 30 seconds to read the panel's line.
 *
 * With `--https FOLDER` the stub speaks HTTPS with a throw-away authority and writes the public
 * authority file to `FOLDER/ca.pem` (the certificate names are localhost and 127.0.0.1).
 * With `--agents FILE` (Lot P3) the stub serves that file at `GET /ide/v1/agents`, read again at
 * each request as the server does; a missing file is an empty catalogue.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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

/**
 * Lot P3: the administrator's file (`{"agents": [...]}`, the server's `docs/CONFIGURATION.md`) read
 * at each request and served as the contract's list, unchecked (the extension checks each entry);
 * a file that cannot be read or has no `agents` list is an empty catalogue, as on the server.
 */
function agentsFile(file: string): () => unknown {
  return () => {
    try {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as { agents?: unknown };
      return {
        object: "list",
        ide_api: 1,
        data: Array.isArray(parsed.agents) ? parsed.agents : [],
      };
    } catch {
      return { object: "list", ide_api: 1, data: [] };
    }
  };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      mode: { type: "string", default: "ok" },
      port: { type: "string", default: "8099" },
      key: { type: "string" },
      https: { type: "string" },
      agents: { type: "string" },
      "memory-gb": { type: "string" },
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
    // Lot P4f: each phase stays long enough to be read and captured; the silence passes the
    // extension's 15 seconds.
    phaseMs: 25000,
    silentMs: 40000,
    // Lot P2a: a request with real pictures is read whole, up to the contract's body ceiling.
    maxBodyBytes: STUB_IDE_MAX_BODY_BYTES,
    // Lot R8: the desktop application holds the server long enough to read the panel's line.
    retryAfterSeconds: 25,
    ...(values["memory-gb"] === undefined ? {} : { memoryGb: Number(values["memory-gb"]) }),
    ...(values.agents === undefined ? {} : { agents: agentsFile(path.resolve(values.agents)) }),
    onChat: (event) => {
      const time = new Date().toISOString().slice(11, 19);
      const what = `scenario=${event.scenario}${event.code !== undefined ? ` code=${event.code}` : ""}`;
      const end =
        event.phase === "end" ? ` ms=${event.ms ?? 0} complete=${String(event.complete)}` : "";
      // Lot P2a: the count of image parts and their decoded bytes, never the bytes themselves.
      const images =
        event.images === undefined ? "" : ` images=${event.images} image_bytes=${event.imageBytes}`;
      // Lot P4a: the reasoning level the request named (a word of the contract, never text).
      const effort =
        event.effort === undefined
          ? ""
          : ` effort=${/^[a-z]{1,16}$/.test(event.effort) ? event.effort : "other"}`;
      // Lot P4f: whether the request asked for its phases and carried the workstation's label
      // (the label itself is never printed).
      const line = `${event.phases === true ? " phases" : ""}${event.labelled === true ? " labelled" : ""}`;
      console.log(
        `${time} chat#${event.id} ${event.phase} ${what} model=${event.model ?? "-"} tools=${event.tools}${effort}${line}${images}${end}`,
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
