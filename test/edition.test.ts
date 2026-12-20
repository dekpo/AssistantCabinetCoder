/**
 * Lot P8e: the edition the server names (`edition` in `GET /ide/v1/models`, server D-157, contract
 * section 1). Read as given; absent or unknown, the panel keeps what this computer holds (Lot P6d:
 * the folder and the marker of a Personal edition), and an older server is a `server` edition.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, describe, it } from "node:test";
import { parseModels } from "../src/client";
import { PANEL } from "../src/messages";
import type { ServerEdition } from "../src/platform";
import type { HostMessage, ViewState } from "../src/protocol";
import { ChatSession, type SessionHost, type SessionResolution } from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { closeAgents } from "../src/transport";
import { startScripted, type Scripted } from "./support/fake-server";

const servers: Scripted[] = [];
const folders: string[] = [];
after(async () => {
  for (const server of servers) {
    await server.close();
  }
  for (const folder of folders) {
    await fs.rm(folder, { recursive: true, force: true });
  }
  closeAgents();
});

function modelsBody(edition: unknown): Record<string, unknown> {
  return {
    object: "list",
    ide_api: 1,
    features: {},
    data: [],
    ...(edition === undefined ? {} : { edition }),
  };
}

describe("the edition in the model list", () => {
  it("is read when the server names it, and left out otherwise", () => {
    assert.equal(parseModels(modelsBody("personal")).edition, "personal");
    assert.equal(parseModels(modelsBody("server")).edition, "server");
    for (const other of [undefined, "Personal", "home", 1, null]) {
      assert.equal("edition" in parseModels(modelsBody(other)), false, String(other));
    }
  });
});

/** A panel whose computer holds `local` (or nothing), against a server that names `named`. */
async function noModelSentence(local: ServerEdition | undefined, named: unknown): Promise<string> {
  const server = await startScripted((req, res) => {
    const body = req.url === "/health" ? { status: "ok" } : modelsBody(named);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  });
  servers.push(server);
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-edition-"));
  folders.push(folder);
  const posted: HostMessage[] = [];
  let now = 1_700_000_000_000;
  const host: SessionHost = {
    store: new FileStore(folder),
    resolve: () =>
      Promise.resolve({
        ok: true,
        options: { baseUrl: server.url, timeoutSeconds: 10 },
        ...(local === undefined ? {} : { edition: local }),
      } as SessionResolution),
    post: (message) => posted.push(message),
    confirmDelete: () => Promise.resolve(true),
    log: () => undefined,
    preferredModel: () => undefined,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => (now += 1),
  };
  const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
  await session.receive({ type: "ready" });
  await session.receive({ type: "send", text: "hello" });
  const states = posted.filter((message) => message.type === "state");
  const last = states[states.length - 1];
  assert.ok(last !== undefined && last.type === "state");
  return (last.state as ViewState).notice ?? "";
}

describe("the sentences follow the edition the server names", () => {
  it("names a Personal edition reached elsewhere, which this computer does not hold", async () => {
    assert.equal(await noModelSentence(undefined, "personal"), PANEL.noModelsPersonal);
  });

  it("keeps what this computer holds when the server names nothing (a server of 0.1.47 or before)", async () => {
    assert.equal(await noModelSentence("personal", undefined), PANEL.noModelsPersonal);
    assert.equal(await noModelSentence(undefined, undefined), PANEL.noModels);
  });

  it("believes the server over this computer when it names its edition", async () => {
    assert.equal(await noModelSentence("personal", "server"), PANEL.noModels);
  });
});
