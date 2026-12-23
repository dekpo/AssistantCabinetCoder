/**
 * Lot P8d (D-097): the pure parts of the bench's design checks (`test/bench/design-check.ts`): the
 * contrast formula, the bound for large text, the verdict of each check from a page's facts, the
 * names of the kept pages and the blind order. The browser part is checked by hand on three known
 * pages (the decision says which).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DESIGN_CHECKS,
  blend,
  contrastRatio,
  designChecks,
  neededRatio,
  pageName,
  shuffled,
  type DesignFacts,
} from "./bench/design-check";

const WHITE = { r: 255, g: 255, b: 255, a: 1 };
const BLACK = { r: 0, g: 0, b: 0, a: 1 };

function facts(overrides: Partial<DesignFacts> = {}): DesignFacts {
  return {
    fields: 2,
    unlabelled: 0,
    textless: 0,
    lowContrast: 0,
    scrollWidth: 360,
    innerWidth: 360,
    emptyChanged: true,
    emptyRefused: false,
    emptyBad: false,
    resultFound: true,
    resultLive: true,
    ...overrides,
  };
}

describe("the design checks of task 38's pages", () => {
  it("computes the contrast ratio of the standard", () => {
    assert.equal(contrastRatio(BLACK, WHITE), 21);
    assert.equal(contrastRatio(WHITE, WHITE), 1);
    const grey = { r: 0x76, g: 0x76, b: 0x76, a: 1 };
    assert.equal(contrastRatio(grey, WHITE).toFixed(2), "4.54");
  });

  it("blends a colour that lets the background through", () => {
    assert.deepEqual(blend({ r: 0, g: 0, b: 0, a: 0.5 }, WHITE), {
      r: 127.5,
      g: 127.5,
      b: 127.5,
      a: 1,
    });
    assert.deepEqual(blend(BLACK, WHITE), BLACK);
  });

  it("asks 4.5 of normal text and 3 of large text", () => {
    assert.equal(neededRatio(16, 400), 4.5);
    assert.equal(neededRatio(24, 400), 3);
    assert.equal(neededRatio(18.66, 700), 3);
    assert.equal(neededRatio(18.66, 400), 4.5);
  });

  it("meets all five checks on a page that does everything", () => {
    const checks = designChecks(facts());
    assert.deepEqual(
      DESIGN_CHECKS.filter((check) => checks[check]),
      [...DESIGN_CHECKS],
    );
  });

  it("misses each check on its own fault", () => {
    assert.equal(designChecks(facts({ unlabelled: 1 })).labels, false);
    assert.equal(designChecks(facts({ textless: 1 })).labels, false);
    assert.equal(designChecks(facts({ fields: 0 })).labels, false);
    assert.equal(designChecks(facts({ lowContrast: 1 })).contrast, false);
    assert.equal(designChecks(facts({ scrollWidth: 362 })).reflow, false);
    assert.equal(designChecks(facts({ scrollWidth: 361 })).reflow, true);
    assert.equal(designChecks(facts({ emptyBad: true })).emptyState, false);
    assert.equal(designChecks(facts({ emptyChanged: false })).emptyState, false);
    assert.equal(designChecks(facts({ emptyChanged: false, emptyRefused: true })).emptyState, true);
    assert.equal(designChecks(facts({ resultLive: false })).liveResult, false);
    assert.equal(designChecks(facts({ resultFound: false })).liveResult, false);
  });

  it("reads a kept page's name back", () => {
    assert.deepEqual(pageName("coder-mini.design-interface.run7"), {
      model: "coder-mini",
      arm: "design-interface",
      run: 7,
    });
    assert.deepEqual(pageName("coder-medium.off.run10"), {
      model: "coder-medium",
      arm: "off",
      run: 10,
    });
    assert.equal(pageName("notes.txt"), undefined);
  });

  it("orders the blind look by a hash, the same every time, not by name", () => {
    const names = [
      "a.off.run1",
      "a.off.run2",
      "a.design-interface.run1",
      "a.design-interface.run2",
    ];
    const once = shuffled(names, (name) => name);
    assert.deepEqual(
      shuffled(names, (name) => name),
      once,
    );
    assert.deepEqual([...once].sort(), [...names].sort());
  });
});
