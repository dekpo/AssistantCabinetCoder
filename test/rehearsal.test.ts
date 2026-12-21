/**
 * Lot P8m (D-122): the faults the dress rehearsal found and corrected. A wrong address that
 * answers with another web program's page is not "the editor surface is off"; the line shown
 * between two tries does not name a model engine; the Personal edition's sentence without a model
 * says how much memory the smallest one needs; and the real-tasks bench survives a browser that
 * still holds its profile folder on Windows.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { failureFromResponse } from "../src/client";
import { AGENT_PANEL, PANEL, UI } from "../src/messages";
import { removeProject } from "./bench/real-tasks";
import { readText } from "./support/repo";

describe("the dress rehearsal's corrections", () => {
  it("reads a 404 page that is not JSON as an unexpected answer, not as the surface off", () => {
    const page = "<!DOCTYPE html><html><body><h1>Error response</h1><p>404</p></body></html>";
    assert.equal(failureFromResponse(404, page, "ide").code, "unexpected_response");
    assert.equal(failureFromResponse(404, "", "ide").code, "unexpected_response");
    assert.equal(failureFromResponse(404, "[1, 2]", "ide").code, "unexpected_response");
    assert.equal(failureFromResponse(404, '{"detail":"Not Found"}', "ide").code, "ide_surface_off");
  });

  it("says what is waited for between two tries without naming an engine", () => {
    assert.ok(!/engine/i.test(AGENT_PANEL.pausing));
    assert.match(AGENT_PANEL.pausing, /before trying again/);
  });

  it("names the memory the smallest model for code needs on the Personal edition", () => {
    assert.match(PANEL.noModelsPersonal, /16 GB/);
    assert.match(PANEL.noModelsPersonal, /coder-mini/);
  });

  it("says once, at the first start, where the panel is, with a button that shows it", () => {
    assert.match(UI.firstStart, /Cabinet Coder/);
    assert.match(UI.firstStart, /on the right of the window/);
    assert.equal(UI.firstStartOpen, "Open the Panel");
    const source = readText("src/extension.ts");
    assert.match(source, /FIRST_START_KEY = "assistantCabinetCoder\.firstStartShown"/);
    assert.match(source, /globalState\.get<boolean>\(FIRST_START_KEY\) !== true/);
    assert.match(source, /globalState\.update\(FIRST_START_KEY, true\)/);
    assert.match(source, /showInformationMessage\(UI\.firstStart, UI\.firstStartOpen\)/);
  });

  it("removes a project folder, and leaves one a browser still holds without stopping the bench", () => {
    const seen: string[] = [];
    assert.equal(
      removeProject("folder-a", ((path: string) => {
        seen.push(path);
      }) as never),
      true,
    );
    assert.deepEqual(seen, ["folder-a"]);
    for (const code of ["EPERM", "EBUSY", "ENOTEMPTY"]) {
      const held = (() => {
        throw Object.assign(new Error("held"), { code });
      }) as never;
      assert.equal(removeProject("folder-b", held), false);
    }
    const other = (() => {
      throw Object.assign(new Error("other"), { code: "EACCES" });
    }) as never;
    assert.throws(() => removeProject("folder-c", other), /other/);
  });
});
