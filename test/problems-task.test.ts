/**
 * The bench's task 24 (Lot P4c, D-067): its project, the played editor (the real TypeScript
 * checker, for the files it has open or the whole project), the check of the files afterwards and
 * the mark of a reasoning written as text. The bench itself is never run here (it needs a server).
 */
import assert from "node:assert/strict";
import { promises as fs, writeFileSync } from "node:fs";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  PROBLEMS_PROJECT,
  benchProblemSource,
  callArguments,
  checkProblemsProject,
  projectErrors,
  readProblemsProject,
  startsWithReasoning,
  writeProblemsProject,
} from "./bench/problems-task";

let folder: string;

before(() => {
  folder = writeProblemsProject();
});

after(async () => {
  await fs.rm(folder, { recursive: true, force: true });
});

/** The project with `linePrice` changed and only the callers named given the rate. */
function changed(fixed: readonly string[]): Record<string, string> {
  const files = { ...PROBLEMS_PROJECT };
  files["src/price.ts"] = (files["src/price.ts"] ?? "")
    .replace(
      "linePrice(unitPrice: number, quantity: number): number {\n  return unitPrice * quantity;",
      "linePrice(unitPrice: number, quantity: number, taxRate: number): number {\n  return unitPrice * quantity * (1 + taxRate);",
    )
    .replace(
      "linePrice(line.unitPrice, line.quantity)",
      fixed.includes("src/price.ts")
        ? "linePrice(line.unitPrice, line.quantity, 0.2)"
        : "linePrice(line.unitPrice, line.quantity)",
    );
  if (fixed.includes("src/cart.ts")) {
    files["src/cart.ts"] = (files["src/cart.ts"] ?? "").replace(
      "linePrice(item.price, item.quantity)",
      "linePrice(item.price, item.quantity, 0.2)",
    );
  }
  if (fixed.includes("src/report.ts")) {
    files["src/report.ts"] = (files["src/report.ts"] ?? "").replace(
      "linePrice(unitPrice, quantity)",
      "linePrice(unitPrice, quantity, 0.2)",
    );
  }
  return files;
}

function write(files: Readonly<Record<string, string>>): void {
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(path.join(folder, name), text);
  }
}

describe("the bench's task 24", () => {
  it("starts from a project without an error, its calls counted", () => {
    write(PROBLEMS_PROJECT);
    assert.equal(projectErrors(folder), 0);
    assert.deepEqual(readProblemsProject(folder), { ...PROBLEMS_PROJECT });
    assert.deepEqual(callArguments(PROBLEMS_PROJECT["src/price.ts"] ?? ""), [2]);
    assert.deepEqual(callArguments("linePrice(a, f(b, c), [d, e]) + linePrice()"), [3, 0]);
    assert.deepEqual(checkProblemsProject(PROBLEMS_PROJECT, 0), {
      score: "wrong",
      met: ["no error left"],
      missed: ["taxRate parameter", "taxRate used", "callers pass the rate"],
    });
  });

  it("plays an editor that checks the files it has open, or the whole project", () => {
    write(changed([]));
    const price = path.join(folder, "src", "price.ts");
    const cart = path.join(folder, "src", "cart.ts");
    const opened = new Set<string>([price]);
    const open = benchProblemSource(folder, "open", opened);
    assert.deepEqual(
      open.ofFile(price).map((problem) => [problem.line + 1, problem.severity, problem.code]),
      [[10, "error", "2554"]],
    );
    assert.deepEqual(open.ofFile(cart), []);
    assert.deepEqual(
      open.all().map((problem) => path.basename(problem.absolute)),
      ["price.ts"],
    );
    const project = benchProblemSource(folder, "project", opened);
    assert.deepEqual(
      project
        .all()
        .map((problem) => path.basename(problem.absolute))
        .sort(),
      ["cart.ts", "price.ts", "report.ts"],
    );
    assert.equal(projectErrors(folder), 3);
  });

  it("scores the files afterwards: right, partial or wrong", () => {
    const partial = changed(["src/price.ts"]);
    write(partial);
    assert.deepEqual(checkProblemsProject(partial, projectErrors(folder)), {
      score: "partial",
      met: ["taxRate parameter", "taxRate used"],
      missed: ["no error left", "callers pass the rate"],
    });
    const right = changed(["src/price.ts", "src/cart.ts", "src/report.ts"]);
    write(right);
    assert.equal(projectErrors(folder), 0);
    assert.equal(checkProblemsProject(right, 0).score, "right");
  });

  it("marks an answer that starts with the model's reasoning written as text", () => {
    for (const text of [
      "We need to add the parameter.",
      "  Let me look at the callers.",
      "The user wants a tax rate.",
      "Okay, so the function...",
    ]) {
      assert.equal(startsWithReasoning(text), true, text);
    }
    for (const text of [
      "I changed src/price.ts, src/cart.ts and src/report.ts.",
      "Changed files: src/price.ts.",
      "The function now takes a tax rate. We need to keep it.",
    ]) {
      assert.equal(startsWithReasoning(text), false, text);
    }
  });
});
