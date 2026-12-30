/**
 * Lot L02 (D-146): a folder of tasks kept outside the repository (`--tasks-dir`), in the format of
 * `docs/BENCH-TASK-FORMAT.md`. The tests read a small invented task folder (`test/fixtures/
 * outside-tasks/word-count`, never one of the 13 exam tasks), change copies of it to see each
 * refusal, and score it as `real-check.js` does with Node's own test runner (no Python, no browser).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { examList, fileHash, textHash, type ExamsFile } from "./bench/exams";
import { isMission } from "./bench/mission-tasks";
import {
  MAX_TASK_FILE_BYTES,
  OUTSIDE_FIRST_NUMBER,
  OutsideTaskError,
  TASK_FORMAT,
  isOutsideNumber,
  loadOutsideTask,
  loadOutsideTasks,
  parseTaskSpec,
} from "./bench/outside-tasks";
import { REAL_TASK_NUMBERS, writeRealProject } from "./bench/real-tasks";
import { MISSION_TASK_NUMBERS } from "./bench/mission-tasks";
import { checkTask } from "./bench/task-check";
import { ROOT, readJson } from "./support/repo";

const FIXTURES = path.join(ROOT, "test", "fixtures", "outside-tasks");
const GOOD = readJson<Record<string, unknown>>("test/fixtures/outside-tasks/word-count/task.json");
let parent: string;
let counter = 0;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-outside-")));
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

/** A copy of the fixture's task in a folder of its own, changed by `change`. */
async function copyOf(
  change: (folder: string) => Promise<void> = () => Promise.resolve(),
  name = "word-count",
): Promise<{ root: string; folder: string }> {
  counter += 1;
  const root = path.join(parent, `tasks-${counter}`);
  const folder = path.join(root, name);
  await fs.cp(path.join(FIXTURES, "word-count"), folder, { recursive: true });
  await change(folder);
  return { root, folder };
}

const faultsOf = (found: ReturnType<typeof loadOutsideTask>): string[] =>
  "faults" in found ? found.faults : [];

describe("a task folder's description", () => {
  it("is read, with the number, the language and every requirement", () => {
    const found = parseTaskSpec(GOOD, "word-count");
    assert.ok("spec" in found, JSON.stringify(found));
    assert.equal(found.spec.number, 1001);
    assert.equal(found.spec.language, "javascript");
    assert.deepEqual(
      found.spec.requirements.map((requirement) => requirement.id),
      ["R1", "R2", "R3"],
    );
    assert.equal(found.spec.requirements[2]?.guard, true);
    assert.equal(GOOD["format"], TASK_FORMAT);
  });

  it("is refused when its number could be mistaken for a bench task", () => {
    for (const number of [1, 38, 54, 999, 1000.5, "1001"]) {
      const found = parseTaskSpec({ ...GOOD, number }, "word-count");
      assert.ok("faults" in found, String(number));
    }
    assert.ok(OUTSIDE_FIRST_NUMBER > Math.max(...REAL_TASK_NUMBERS, ...MISSION_TASK_NUMBERS));
    assert.equal(isOutsideNumber(54), false);
    assert.equal(isOutsideNumber(1000), true);
  });

  it("is refused for each part that does not follow the format, all faults at once", () => {
    const bad = {
      ...GOOD,
      format: 2,
      name: "Other Name",
      language: "php",
      request: "  ",
      hidden: { runner: "unittest", entries: [] },
      requirements: [
        { id: "R1", label: "a", tests: ["t"], guard: true },
        { id: "R1", label: "b", tests: [] },
      ],
      wrong: [{ label: "w", dir: "elsewhere/x", breaks: "R9" }],
    };
    const found = parseTaskSpec(bad, "word-count");
    assert.ok("faults" in found);
    const text = found.faults.join("\n");
    for (const part of [
      /"format"/,
      /"name"/,
      /"language"/,
      /"request"/,
      /hidden/,
      /tests/,
      /wrong\[0\]/,
    ]) {
      assert.match(text, part);
    }
  });

  it("is refused when the runner does not fit the language, a path leaves the task or all requirements only guard", () => {
    assert.ok(
      "faults" in
        parseTaskSpec(
          { ...GOOD, hidden: { runner: "unittest", entries: ["a.cjs"] } },
          "word-count",
        ),
    );
    assert.ok(
      "faults" in
        parseTaskSpec(
          { ...GOOD, hidden: { runner: "node-test", entries: ["../outside.cjs"] } },
          "word-count",
        ),
    );
    assert.ok(
      "faults" in
        parseTaskSpec(
          { ...GOOD, requirements: [{ id: "R1", label: "g", tests: ["t"], guard: true }] },
          "word-count",
        ),
    );
    assert.ok(
      "faults" in
        parseTaskSpec(
          { ...GOOD, stable: { files: ["a"], argv: ["rm", "-rf", "x"], runner: "tap", count: 1 } },
          "word-count",
        ),
    );
    assert.ok("faults" in parseTaskSpec([], "word-count"));
    const python = parseTaskSpec(
      { ...GOOD, language: "python", hidden: { runner: "unittest", entries: ["sub/test_x.py"] } },
      "word-count",
    );
    assert.ok("faults" in python);
    assert.match(python.faults.join("\n"), /directly in hidden/);
  });
});

describe("a folder of tasks", () => {
  it("is read: the project, the hidden tests, the reference and the faulty project", async () => {
    const { folder } = await copyOf();
    const found = loadOutsideTask(folder);
    assert.ok("task" in found, JSON.stringify(found));
    const task = found.task;
    assert.equal(task.number, 1001);
    assert.equal(task.name, "word-count");
    assert.deepEqual(Object.keys(task.project).sort(), [
      "package.json",
      "src/words.js",
      "test/shout.test.js",
    ]);
    assert.deepEqual(task.needs, ["node"]);
    assert.ok(isMission(task));
    assert.equal(task.requirements.length, 3);
    assert.equal(task.stable?.count, 1);
    assert.deepEqual(Object.keys(task.stable?.files ?? {}), ["test/shout.test.js"]);
    assert.deepEqual(Object.keys(task.right), ["src/words.js"]);
    assert.match(task.right["src/words.js"] ?? "", /longestWord/);
    assert.equal(task.wrong.length, 1);
    assert.equal(task.wrong[0]?.label, "countWords only");
    // The hidden tests are never part of the project the agent finds.
    assert.equal(
      Object.keys(task.project).some((name) => /hidden/.test(name)),
      false,
    );
  });

  it("is run in the order of the task numbers, from the folder, whatever the folders' names", async () => {
    const root = path.join(parent, "two");
    await fs.mkdir(root, { recursive: true });
    await fs.cp(path.join(FIXTURES, "word-count"), path.join(root, "word-count"), {
      recursive: true,
    });
    const second = path.join(root, "a-first");
    await fs.cp(path.join(FIXTURES, "word-count"), second, { recursive: true });
    const spec = { ...GOOD, number: 1000, name: "a-first" };
    await fs.writeFile(path.join(second, "task.json"), JSON.stringify(spec));
    const tasks = loadOutsideTasks(root);
    assert.deepEqual(
      tasks.map((task) => task.number),
      [1000, 1001],
    );
  });

  it("is refused whole, with every fault, when one task does not follow the format", async () => {
    const root = path.join(parent, "mixed");
    await fs.mkdir(root, { recursive: true });
    await fs.cp(path.join(FIXTURES, "word-count"), path.join(root, "word-count"), {
      recursive: true,
    });
    const broken = path.join(root, "broken");
    await fs.mkdir(broken, { recursive: true });
    await fs.writeFile(path.join(broken, "task.json"), "not json");
    await assert.rejects(
      async () => loadOutsideTasks(root),
      (error: unknown) => {
        assert.ok(error instanceof OutsideTaskError);
        assert.match(error.faults.join("\n"), /broken: task\.json is missing or is not JSON/);
        return true;
      },
    );
  });

  it("is refused for two tasks with one number, an empty folder and a folder that cannot be read", async () => {
    const root = path.join(parent, "twins");
    await fs.mkdir(root, { recursive: true });
    for (const name of ["word-count", "word-twin"]) {
      const folder = path.join(root, name);
      await fs.cp(path.join(FIXTURES, "word-count"), folder, { recursive: true });
      await fs.writeFile(path.join(folder, "task.json"), JSON.stringify({ ...GOOD, name }));
    }
    assert.throws(() => loadOutsideTasks(root), /Two tasks have the number 1001/);
    const empty = path.join(parent, "empty");
    await fs.mkdir(empty);
    assert.throws(() => loadOutsideTasks(empty), /holds no task/);
    assert.throws(() => loadOutsideTasks(path.join(parent, "nowhere")), /cannot be read/);
  });

  it("is refused when a file is missing, in the project, or not text, or too large", async () => {
    const noHidden = await copyOf((folder) =>
      fs.rm(path.join(folder, "hidden"), { recursive: true }),
    );
    assert.match(
      faultsOf(loadOutsideTask(noHidden.folder)).join("\n"),
      /hidden\/ is missing|folder hidden/,
    );
    const leaked = await copyOf((folder) =>
      fs.copyFile(
        path.join(folder, "hidden", "words.hidden.test.cjs"),
        path.join(folder, "project", "words.hidden.test.cjs"),
      ),
    );
    assert.match(faultsOf(loadOutsideTask(leaked.folder)).join("\n"), /never in the project/);
    const binary = await copyOf((folder) =>
      fs.writeFile(path.join(folder, "project", "logo.bin"), Buffer.from([0xff, 0xfe, 0xfd])),
    );
    assert.match(faultsOf(loadOutsideTask(binary.folder)).join("\n"), /not UTF-8 text/);
    const large = await copyOf((folder) =>
      fs.writeFile(path.join(folder, "project", "big.txt"), "x".repeat(MAX_TASK_FILE_BYTES + 1)),
    );
    assert.match(faultsOf(loadOutsideTask(large.folder)).join("\n"), /larger than/);
    const noReference = await copyOf((folder) =>
      fs.rm(path.join(folder, "right"), { recursive: true }),
    );
    assert.match(faultsOf(loadOutsideTask(noReference.folder)).join("\n"), /reference solution/);
  });

  it("is refused when the folder's name is not the task's name", async () => {
    const { folder } = await copyOf(() => Promise.resolve(), "other-name");
    assert.match(faultsOf(loadOutsideTask(folder)).join("\n"), /must be the folder's name/);
  });

  it("is refused when its request or a long file copies an exam", async () => {
    const exams = examList(ROOT);
    const copying: ExamsFile = {
      ...exams,
      tasks: exams.tasks.map((task, at) =>
        at === 0 ? { ...task, request: textHash(String(GOOD["request"])) } : task,
      ),
    };
    const { folder } = await copyOf();
    assert.match(faultsOf(loadOutsideTask(folder, copying)).join("\n"), /request of exam task 38/);
    assert.equal("task" in loadOutsideTask(folder, exams), true);
    const text = readLong();
    const { folder: second } = await copyOf((made) =>
      fs.writeFile(path.join(made, "project", "src", "long.js"), text),
    );
    const owning: ExamsFile = {
      ...exams,
      tasks: exams.tasks.map((task, at) =>
        at === 1 ? { ...task, files: { "x.js": fileHash(text) } } : task,
      ),
    };
    assert.match(
      faultsOf(loadOutsideTask(second, owning)).join("\n"),
      /long\.js is a file of exam task 39|file src\/long\.js is a file of exam task 39/,
    );
  });
});

function readLong(): string {
  return `// a long invented file\n${"const filler = 'filler';\n".repeat(30)}`;
}

describe("the check of an outside task, as real-check.js runs it", () => {
  it("passes the fixture: it fails as given, passes on its reference and fails on its faulty project", async () => {
    const { folder } = await copyOf();
    const found = loadOutsideTask(folder);
    assert.ok("task" in found);
    const checked = await checkTask(found.task);
    assert.ok("lines" in checked, JSON.stringify(checked));
    assert.deepEqual(
      checked.lines.map((line) => [line.project, line.passed, line.ok]),
      [
        ["as given", false, true],
        ["right", true, true],
        ["countWords only", false, true],
      ],
    );
    assert.equal(checked.wrong, 0);
    const given = checked.lines[0];
    assert.equal(given?.missed.length, 3);
    // The faulty project misses the requirement it breaks, and only that one.
    assert.deepEqual(checked.lines[2]?.missed, [
      "longestWord gives the first of the longest words",
    ]);
  });

  it("refuses a task whose hidden tests already pass on the project as given, or fail on its reference", async () => {
    // The reference is the project as given: the hidden tests cannot pass on it.
    const noWork = await copyOf(async (folder) => {
      await fs.copyFile(
        path.join(folder, "project", "src", "words.js"),
        path.join(folder, "right", "src", "words.js"),
      );
    });
    const first = loadOutsideTask(noWork.folder);
    assert.ok("task" in first);
    const failing = await checkTask(first.task);
    assert.ok("lines" in failing);
    assert.ok(failing.wrong > 0);
    assert.equal(failing.lines.find((line) => line.project === "right")?.ok, false);
    // The given project already meets the requirements: the work is done before it starts.
    const done = await copyOf(async (folder) => {
      await fs.copyFile(
        path.join(folder, "right", "src", "words.js"),
        path.join(folder, "project", "src", "words.js"),
      );
    });
    const second = loadOutsideTask(done.folder);
    assert.ok("task" in second);
    const already = await checkTask(second.task);
    assert.ok("lines" in already);
    assert.ok(already.wrong > 0);
    assert.equal(already.lines.find((line) => line.project === "as given")?.ok, false);
  });

  it("scores a run's project by the hidden tests, written beside it and never inside it", async () => {
    const { folder } = await copyOf();
    const found = loadOutsideTask(folder);
    assert.ok("task" in found);
    const made = writeRealProject(found.task, found.task.right);
    try {
      const check = await found.task.score(made.folder, "");
      assert.equal(check.passed, true, JSON.stringify(check));
      assert.equal(check.missed.length, 0);
      const inside = await fs.readdir(made.folder);
      assert.equal(
        inside.some((name) => name.includes("hidden")),
        false,
      );
      assert.ok((await fs.readdir(path.dirname(made.folder))).includes("hidden"));
    } finally {
      made.remove();
    }
  });
});
