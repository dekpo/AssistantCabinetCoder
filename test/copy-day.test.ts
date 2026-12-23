/**
 * The day session of 21 December 2026 (D-107): the day of a repository's copy is the user's
 * calendar day, as the export's has been since the morning's human test of P8i, never the UTC one.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exportDay } from "../src/export";
import { copyDay } from "../src/repositories";

describe("the day of a repository's copy", () => {
  it("is the user's day, not the UTC one", () => {
    assert.equal(copyDay(new Date(2026, 11, 21, 0, 36).getTime()), "2026-12-21");
    assert.equal(copyDay(new Date(2026, 11, 20, 23, 59).getTime()), "2026-12-20");
    assert.equal(copyDay(new Date(2027, 0, 5, 12, 0).getTime()), "2027-01-05");
  });

  it("is the day the export names for the same moment", () => {
    for (const hour of [0, 1, 6, 12, 18, 22, 23]) {
      const at = new Date(2026, 5, 30, hour, 59).getTime();
      assert.equal(copyDay(at), exportDay(at));
    }
  });
});
