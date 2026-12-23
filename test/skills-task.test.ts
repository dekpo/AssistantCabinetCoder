/**
 * Lot P8b: the bench's task 37 (`test/bench/skills-task.ts`). Its three skills are read by the
 * panel's own reader, its requests are ten that a skill fits and five that none fits, and its check
 * scores the shapes of real answers (lesson 39: a mark written with a non-breaking hyphen).
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, it } from "node:test";
import type { AssistantTurn } from "../src/conversation";
import { readSkills } from "../src/skills";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  INVENTED_SKILLS,
  SKILL_REQUESTS,
  checkSkillAnswer,
  holdsMark,
  writeSkillsProject,
} from "./bench/skills-task";

function answer(text: string, chosen: string[]): AssistantTurn {
  return {
    role: "assistant",
    text,
    model: "m",
    steps: [
      {
        text: "",
        calls: chosen.map((name, index) => ({
          id: `c${index}`,
          name: "use_skill",
          arguments: JSON.stringify({ name }),
          status: "done",
          result: "",
        })),
      },
    ],
  } as unknown as AssistantTurn;
}

describe("task 37", () => {
  it("writes three skills that the panel reads, and none with --skills off", async () => {
    const on = writeSkillsProject(true);
    const off = writeSkillsProject(false);
    try {
      const read = await readSkills(nodeWorkspaceFs, [{ place: "user", folder: on.skills }]);
      assert.deepEqual(
        read.map((skill) => skill.name).sort(),
        INVENTED_SKILLS.map((skill) => skill.name).sort(),
      );
      assert.deepEqual(
        await readSkills(nodeWorkspaceFs, [{ place: "user", folder: off.skills }]),
        [],
      );
      assert.ok(existsSync(`${on.project}/src/cart.js`));
    } finally {
      on.remove();
      off.remove();
    }
    assert.equal(existsSync(on.project), false);
  });

  it("asks ten requests that a skill fits and five that none fits", () => {
    assert.equal(SKILL_REQUESTS.filter((request) => request.skill !== undefined).length, 10);
    assert.equal(SKILL_REQUESTS.filter((request) => request.skill === undefined).length, 5);
    for (const request of SKILL_REQUESTS) {
      assert.ok(
        request.skill === undefined ||
          INVENTED_SKILLS.some((skill) => skill.name === request.skill),
      );
    }
  });

  it("scores the right skill followed, a wrong one, and none", () => {
    const fits = { text: "t", skill: "error-message" };
    const hyphen = String.fromCharCode(0x2011);
    assert.deepEqual(
      checkSkillAnswer(answer(`Too large. (ERR${hyphen}KESTREL)`, ["error-message"]), fits),
      { chosen: ["error-message"], rightChosen: true, wrongChosen: false, followed: true },
    );
    assert.deepEqual(checkSkillAnswer(answer("No mark.", ["regex-explain"]), fits), {
      chosen: ["regex-explain"],
      rightChosen: false,
      wrongChosen: true,
      followed: false,
    });
    const none = { text: "t" };
    assert.deepEqual(checkSkillAnswer(answer("It returns a number.", []), none), {
      chosen: [],
      rightChosen: false,
      wrongChosen: false,
      followed: false,
    });
    assert.equal(checkSkillAnswer(answer("", ["changelog-entry"]), none).wrongChosen, true);
    assert.equal(holdsMark(`[CL${String.fromCharCode(0x2013)}7Q]`, "[CL-7Q]"), true);
  });
});
