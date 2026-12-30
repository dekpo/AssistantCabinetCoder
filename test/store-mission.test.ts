/**
 * Lot M2 (D-138): the store's file `<id>.mission.json`, beside the conversation: written whole,
 * read back strictly, emptied away, removed with its conversation, and a file of another shape or
 * a symbolic link read as none. `store.ts` stays the only writer.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { beginTurn, finishAnswer, newConversation, type Conversation } from "../src/conversation";
import { newMission, serializeMissions, type Mission } from "../src/ledger";
import { FileStore } from "../src/store";

const ID = "mi9xk2ab-0123abcd";
const T0 = 1_700_000_000_000;

let parent: string;
const stores: FileStore[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-store-mission-")));
});

after(async () => {
  await Promise.all(stores.map((store) => store.idle()));
  await fs.rm(parent, { recursive: true, force: true });
});

let counter = 0;

function storeOf(): { root: string; store: FileStore } {
  counter += 1;
  const root = path.join(parent, `store-${counter}`);
  const store = new FileStore(root);
  stores.push(store);
  return { root, store };
}

function conversationOf(): Conversation {
  const conversation = newConversation(ID, T0, "m");
  beginTurn(conversation, "do two things", "m", T0);
  const answer = conversation.turns[1];
  if (answer?.role === "assistant") {
    answer.text = "done";
  }
  finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 1);
  return conversation;
}

function missionOf(): Mission {
  const mission = newMission({
    conversationId: ID,
    turn: 0,
    request: "Do a. Do b.",
    sentences: ["Do a.", "Do b."],
    createdAt: T0,
    requirements: [
      { text: "Do a", priority: "must", dependsOn: [], acceptance: [], files: [], sentences: [0] },
      { text: "Do b", priority: "must", dependsOn: [], acceptance: [], files: [], sentences: [1] },
    ],
    plan: false,
  });
  assert.ok(mission !== undefined);
  return mission;
}

describe("the store's mission file", () => {
  it("is written beside the conversation, read back, emptied away and removed with it", async () => {
    const { root, store } = storeOf();
    await store.save(conversationOf());
    await store.saveMission(ID, [missionOf()]);
    await store.idle();
    assert.deepEqual((await fs.readdir(root)).sort(), [
      "index.json",
      `${ID}.json`,
      `${ID}.mission.json`,
    ]);
    if (process.platform !== "win32") {
      const mode = (await fs.stat(path.join(root, `${ID}.mission.json`))).mode & 0o777;
      assert.equal(mode, 0o600);
    }
    assert.deepEqual(await store.loadMission(ID), [missionOf()]);
    await store.saveMission(ID, []);
    await store.idle();
    assert.deepEqual((await fs.readdir(root)).sort(), ["index.json", `${ID}.json`]);
    await store.saveMission(ID, [missionOf()]);
    await store.remove(ID);
    await store.idle();
    assert.deepEqual((await fs.readdir(root)).sort(), ["index.json"]);
    await assert.rejects(store.saveMission("../x", []));
  });

  it("reads a file of another shape, or of another conversation, as none", async () => {
    const { root, store } = storeOf();
    await fs.mkdir(root, { recursive: true });
    await fs.writeFile(path.join(root, `${ID}.mission.json`), "{}");
    assert.deepEqual(await store.loadMission(ID), []);
    await fs.writeFile(
      path.join(root, `${ID}.mission.json`),
      serializeMissions("other000-0123abcd", [missionOf()]),
    );
    assert.deepEqual(await store.loadMission(ID), []);
    assert.deepEqual(await store.loadMission("missing0-0123abcd"), []);
  });

  it("reads a symbolic link as none", async (t) => {
    const { root, store } = storeOf();
    await fs.mkdir(root, { recursive: true });
    const elsewhere = path.join(parent, `elsewhere-${counter}.json`);
    await fs.writeFile(elsewhere, serializeMissions(ID, [missionOf()]));
    try {
      await fs.symlink(elsewhere, path.join(root, `${ID}.mission.json`));
    } catch {
      t.skip("this computer does not allow symbolic links here");
      return;
    }
    assert.deepEqual(await store.loadMission(ID), []);
  });
});
