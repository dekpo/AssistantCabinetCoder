/**
 * Lot R8 (D-153): `also_first_for_gb`, the field of `coding_range` the server's packages 0.3.4
 * send (server D-198, its contract section 2): an alias counts as rank 1 in each profile it lists,
 * beside its own `profile_gb` and `rank`; the menu shows it once; a value that is not a list of
 * positive whole numbers, ascending, once each, is ignored and the mark stays valid without it.
 * Read in the card, in the menu, in the start model of a new profile, and in a session against the
 * stub's mode `also-first-server` (the range of the server's `CODER-EXTENSION.md` 24.1).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { parseModels } from "../src/client";
import type { CallRecord } from "../src/log";
import {
  listedStartModel,
  modelMenu,
  parseCodingRange,
  startModel,
  type MenuModel,
} from "../src/models";
import type { HostMessage, ViewState } from "../src/protocol";
import { ChatSession, type SessionHost, type SessionResolution } from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { ConversationTabs, type SharedHost } from "../src/tabs";
import { closeAgents } from "../src/transport";
import {
  STUB_ALSO_FIRST_MODELS,
  startStub,
  type Stub,
  type StubOptions,
} from "./stub-gateway/stub";

/** The range the server's packages 0.3.4 send (its 24.1), in its order (by alias). */
const RANGE: MenuModel[] = [
  { id: "coder-compact", codingRange: { profileGb: 8, rank: 1, alsoFirstForGb: [16] } },
  { id: "coder-large", codingRange: { profileGb: 32, rank: 1 } },
  { id: "coder-medium", codingRange: { profileGb: 16, rank: 2 } },
  { id: "coder-mini", codingRange: { profileGb: 8, rank: 2 } },
  { id: "coder-xl", codingRange: { profileGb: 64, rank: 1 } },
];

/** The same range as a server before 0.3.4 would mark it: no `also_first_for_gb`. */
function withoutAlso(models: readonly MenuModel[]): MenuModel[] {
  return models.map((model) =>
    model.codingRange === undefined || model.codingRange === null
      ? model
      : {
          id: model.id,
          codingRange: { profileGb: model.codingRange.profileGb, rank: model.codingRange.rank },
        },
  );
}

describe("also_first_for_gb in a card (Lot R8)", () => {
  it("is read as a list of profiles, and left out when empty", () => {
    assert.deepEqual(parseCodingRange({ profile_gb: 8, rank: 1, also_first_for_gb: [16] }), {
      profileGb: 8,
      rank: 1,
      alsoFirstForGb: [16],
    });
    assert.deepEqual(parseCodingRange({ profile_gb: 8, rank: 1, also_first_for_gb: [16, 32] }), {
      profileGb: 8,
      rank: 1,
      alsoFirstForGb: [16, 32],
    });
    assert.deepEqual(parseCodingRange({ profile_gb: 16, rank: 2, also_first_for_gb: [] }), {
      profileGb: 16,
      rank: 2,
    });
  });

  it("is ignored when it is not a list of positive whole numbers, ascending, once each", () => {
    for (const value of [
      [32, 16],
      [16, 16],
      [0],
      [-8],
      [16.5],
      ["16"],
      [16, null],
      "16",
      16,
      null,
      { 0: 16 },
    ]) {
      assert.deepEqual(
        parseCodingRange({ profile_gb: 8, rank: 1, also_first_for_gb: value }),
        { profileGb: 8, rank: 1 },
        JSON.stringify(value),
      );
    }
  });

  it("does not save a mark that is itself malformed", () => {
    assert.equal(parseCodingRange({ rank: 1, also_first_for_gb: [16] }), null);
  });

  it("is read from the server's list as the stub serves it", () => {
    const result = parseModels({ ide_api: 1, data: STUB_ALSO_FIRST_MODELS });
    const compact = result.models.find((model) => model.id === "coder-compact");
    assert.deepEqual(compact?.codingRange, { profileGb: 8, rank: 1, alsoFirstForGb: [16] });
    const medium = result.models.find((model) => model.id === "coder-medium");
    assert.deepEqual(medium?.codingRange, { profileGb: 16, rank: 2 });
  });
});

describe("the menu with also_first_for_gb (Lot R8)", () => {
  it("shows each alias once, in the order of its first place", () => {
    const menu = modelMenu(RANGE);
    assert.deepEqual(menu.order, [
      "coder-compact",
      "coder-mini",
      "coder-medium",
      "coder-large",
      "coder-xl",
    ]);
    assert.equal(new Set(menu.order).size, menu.order.length);
    assert.deepEqual(menu.range[0], {
      id: "coder-compact",
      profileGb: 8,
      rank: 1,
      alsoFirstForGb: [16],
    });
  });

  it("puts an alias first in a smaller profile at that place", () => {
    const menu = modelMenu([
      { id: "b", codingRange: { profileGb: 8, rank: 1 } },
      { id: "a", codingRange: { profileGb: 16, rank: 2, alsoFirstForGb: [4] } },
    ]);
    assert.deepEqual(menu.order, ["a", "b"]);
  });

  it("gives the page the fields it had, nothing more", async () => {
    const page = await panel({ mode: "also-first-server" });
    const state = lastState(page);
    assert.deepEqual(state.range?.[0], { id: "coder-compact", profileGb: 8, rank: 1 });
    assert.deepEqual(state.models, [
      "coder-compact",
      "coder-mini",
      "coder-medium",
      "coder-large",
      "coder-xl",
    ]);
  });
});

describe("the start model with also_first_for_gb (Lot R8)", () => {
  it("starts a 16 GB server on the alias first there too", () => {
    assert.equal(startModel(modelMenu(RANGE), undefined, 16), "coder-compact");
    // Before the field, the largest profile that fits won: the 16 GB second choice.
    assert.equal(startModel(modelMenu(withoutAlso(RANGE)), undefined, 16), "coder-medium");
  });

  it("starts each other class on its first model, as before", () => {
    const menu = modelMenu(RANGE);
    assert.equal(startModel(menu, undefined, 8), "coder-compact");
    assert.equal(startModel(menu, undefined, 24), "coder-compact");
    assert.equal(startModel(menu, undefined, 32), "coder-large");
    assert.equal(startModel(menu, undefined, 64), "coder-xl");
    assert.equal(startModel(menu, undefined, 128), "coder-xl");
  });

  it("takes the alias as rank 1 at the profile of the server's default when the memory is unknown", () => {
    assert.equal(startModel(modelMenu(RANGE), "coder-medium"), "coder-compact");
    assert.equal(startModel(modelMenu(withoutAlso(RANGE)), "coder-medium"), "coder-compact");
    assert.equal(startModel(modelMenu(RANGE), "coder-large"), "coder-large");
  });

  it("keeps the list's default first (D-121): the field changes nothing there", () => {
    const menu = modelMenu(RANGE);
    assert.equal(listedStartModel(menu, "coder-medium"), "coder-medium");
    assert.equal(listedStartModel(menu, "coder-xl"), "coder-xl");
  });
});

describe("a new profile on a server of 0.3.4's range (Lot R8, the stub)", () => {
  it("starts on coder-compact at 16 GB and on coder-xl at 64 GB when the list names no default", async () => {
    assert.equal(
      lastState(await panel({ mode: "also-first-server", memoryGb: 16 })).model,
      "coder-compact",
    );
    assert.equal(
      lastState(await panel({ mode: "also-first-server", memoryGb: 64 })).model,
      "coder-xl",
    );
    assert.equal(
      lastState(await panel({ mode: "also-first-server", memoryGb: 32 })).model,
      "coder-large",
    );
  });

  it("starts on the list's default when it names one, without reading the health", async () => {
    const page = await panel({
      mode: "also-first-server",
      memoryGb: 16,
      defaultModel: "coder-medium",
    });
    assert.equal(lastState(page).model, "coder-medium");
    assert.equal(
      page.logs.some((record) => record.call === "health"),
      false,
    );
  });
});

let parent: string;
const stubs: Stub[] = [];
const stores: FileStore[] = [];
const all: ChatSession[] = [];

before(async () => {
  parent = await fs.mkdtemp(path.join(os.tmpdir(), "acc-also-first-"));
});

after(async () => {
  await Promise.all(all.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await Promise.all(stubs.map((stub) => stub.close()));
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

interface Panel {
  tabs: ConversationTabs;
  posted: HostMessage[];
  logs: CallRecord[];
}

let counter = 0;

async function panel(stubOptions: StubOptions): Promise<Panel> {
  counter += 1;
  const stub = await startStub(stubOptions);
  stubs.push(stub);
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const posted: HostMessage[] = [];
  const logs: CallRecord[] = [];
  let now = 1_700_000_000_000;
  const resolution: SessionResolution = {
    ok: true,
    options: { baseUrl: stub.url, timeoutSeconds: 10 },
  };
  const base: SharedHost = {
    resolve: () => Promise.resolve(resolution),
    confirmDelete: () => Promise.resolve(true),
    log: (record) => logs.push(record),
    preferredModel: () => undefined,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => (now += 10),
  };
  const tabs = new ConversationTabs({
    base,
    store,
    post: (message) => posted.push(message),
    makeSession: (host: SessionHost) => {
      const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
      all.push(session);
      return session;
    },
    savedTabs: () => undefined,
    saveTabs: () => undefined,
    confirmClose: () => Promise.resolve(true),
    badge: () => undefined,
  });
  await tabs.receive({ type: "ready" });
  await until(() => (states(posted).at(-1)?.models.length ?? 0) > 0);
  await until(() => states(posted).at(-1)?.model !== undefined);
  return { tabs, posted, logs };
}

function states(posted: readonly HostMessage[]): ViewState[] {
  return posted.flatMap((message) => (message.type === "state" ? [message.state] : []));
}

function lastState(page: Panel): ViewState {
  const state = states(page.posted).at(-1);
  assert.ok(state !== undefined);
  return state;
}

async function until(condition: () => boolean, ms = 5000): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > ms) {
      throw new Error("timed out");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
