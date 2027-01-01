/**
 * Lot R8 (D-153): the desktop application first (the server's `CODER-EXTENSION.md` section 22,
 * proposed, not yet in its contract; our `docs/handoffs/SERVER.md` 37.2): the two reasons of
 * `server_busy` and `retry_after_seconds` as the panel reads them, the pause before the request
 * goes again, the flag `features.desktop_first`, and the reason's word on the log line. The pure
 * parts only; the session's part is in `test/session-desktop-first.test.ts`.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BUSY_TIMEOUT_TRIES,
  DESKTOP_JITTER_MS,
  DESKTOP_RETRY_SECONDS,
  MAX_DESKTOP_RETRY_SECONDS,
  busyPause,
  desktopPause,
} from "../src/chat";
import { parseModels } from "../src/client";
import { BUSY_REASONS, DESKTOP_REASONS, busyFrom, isDesktopReason } from "../src/codes";
import { formatCallLine } from "../src/log";
import { SERVER_PANEL } from "../src/messages";
import { SseParser } from "../src/sse";

describe("the reasons of the desktop application first (Lot R8)", () => {
  it("are two more reasons of server_busy, with the names of the server's section 22", () => {
    assert.deepEqual(DESKTOP_REASONS, ["desktop_first", "stopped_for_desktop"]);
    for (const reason of DESKTOP_REASONS) {
      assert.ok((BUSY_REASONS as readonly string[]).includes(reason), reason);
      assert.ok(isDesktopReason(reason), reason);
    }
    assert.equal(isDesktopReason("queue_full"), false);
    assert.equal(isDesktopReason("argument_errors"), false);
    assert.equal(isDesktopReason(undefined), false);
  });

  it("are read with retry_after_seconds, the numbers the line already gave kept", () => {
    assert.deepEqual(
      busyFrom("server_busy", {
        reason: "stopped_for_desktop",
        running: 0,
        waiting: 0,
        limit: 1,
        retry_after_seconds: 5,
      }),
      { reason: "stopped_for_desktop", running: 0, waiting: 0, limit: 1, retryAfterSeconds: 5 },
    );
    assert.deepEqual(busyFrom("server_busy", { reason: "desktop_first", retry_after_seconds: 0 }), {
      reason: "desktop_first",
      retryAfterSeconds: 0,
    });
  });

  it("leave out a retry_after_seconds that is not a whole number from 0", () => {
    for (const value of [-1, 2.5, "5", null, Number.POSITIVE_INFINITY]) {
      assert.deepEqual(
        busyFrom("server_busy", { reason: "desktop_first", retry_after_seconds: value }),
        { reason: "desktop_first" },
        String(value),
      );
    }
  });

  it("come from the stream's error event as the server's 22.3 writes it", () => {
    const parser = new SseParser();
    const events = parser.push(
      'data: {"error":{"code":"server_busy","message":"server_busy","data":{"reason":"stopped_for_desktop","running":0,"waiting":0,"limit":1,"retry_after_seconds":5}}}\n\ndata: [DONE]\n\n',
    );
    const error = events.find((event) => event.kind === "error");
    assert.ok(error?.kind === "error");
    assert.equal(error.code, "server_busy");
    assert.deepEqual(error.busy, {
      reason: "stopped_for_desktop",
      running: 0,
      waiting: 0,
      limit: 1,
      retryAfterSeconds: 5,
    });
  });
});

describe("the pause before the request goes again (Lot R8)", () => {
  it("is the server's retry_after_seconds plus a random part", () => {
    assert.equal(
      desktopPause({ reason: "desktop_first", retryAfterSeconds: 25 }, () => 0),
      25_000,
    );
    assert.equal(
      desktopPause({ reason: "stopped_for_desktop", retryAfterSeconds: 3 }, () => 0.5),
      3_000 + DESKTOP_JITTER_MS / 2,
    );
    assert.ok(desktopPause({ reason: "desktop_first", retryAfterSeconds: 0 }, () => 0.999) < 2_000);
  });

  it("counts a missing retry_after_seconds as 5 seconds", () => {
    assert.equal(DESKTOP_RETRY_SECONDS, 5);
    assert.equal(
      desktopPause({ reason: "desktop_first" }, () => 0),
      5_000,
    );
    assert.equal(
      desktopPause(undefined, () => 0),
      5_000,
    );
  });

  it("never waits more than five minutes at once (Stop ends any wait)", () => {
    assert.equal(MAX_DESKTOP_RETRY_SECONDS, 300);
    assert.equal(
      desktopPause({ reason: "desktop_first", retryAfterSeconds: 86_400 }, () => 0),
      300_000,
    );
  });

  it("leaves the line's own rule as it was: busyPause gives the two reasons no pause", () => {
    for (const reason of DESKTOP_REASONS) {
      assert.equal(
        busyPause(
          { reason, retryAfterSeconds: 5 },
          { timeout: BUSY_TIMEOUT_TRIES, full: 3 },
          () => 0,
        ),
        undefined,
      );
    }
  });
});

describe("the flag and the log line (Lot R8)", () => {
  it("reads features.desktop_first when the server says it, and nothing when it does not", () => {
    const flagged = parseModels({ ide_api: 1, features: { desktop_first: true }, data: [] });
    assert.equal(flagged.features.desktopFirst, true);
    const without = parseModels({ ide_api: 1, features: {}, data: [] });
    assert.equal("desktopFirst" in without.features, false);
  });

  it("writes the reason's word on the chat line, and nothing else of it", () => {
    const line = formatCallLine(
      { call: "chat", durationMs: 3, code: "server_busy", desktop: "stopped_for_desktop" },
      new Date(0),
    );
    assert.match(line, / desktop=stopped_for_desktop\b/);
    assert.match(line, / code=server_busy\b/);
    const other = formatCallLine(
      { call: "chat", durationMs: 3, desktop: "the desktop said hello" },
      new Date(0),
    );
    assert.equal(other.includes("desktop="), false);
  });

  it("says it in the panel's own words, in plain ASCII", () => {
    assert.match(SERVER_PANEL.desktopFirst, /desktop application is using the server/);
    assert.match(SERVER_PANEL.desktopFirst, /starts again by itself/);
    assert.match(SERVER_PANEL.desktopTab, /^[ -~]+$/);
  });
});
