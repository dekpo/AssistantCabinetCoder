# Session R1: publish version 1.1.0

> **Written on 26 December 2026 (D-134 point 1).** The owner said yes to publishing 1.1.0 now, before the mission plan's lots (`docs/MISSION-PLAN.md`); this changes D-129 point 2 (which held it back). Read `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, D-125 to D-129, and `docs/human-tests/P4b-release.md` section 4 (how 1.0.0 was published) first.

Branch: `feat/r1-publish-1.1.0`, from `develop`. No code changes. Estimate: about 45 minutes, all of it with the owner, one step per message, every step written from the window or page in front of the agent (lesson 168).

## Facts

- The package is the file already in the PC's working folder, `assistant-cabinet-coder-1.1.0.vsix`, SHA-256 `eca2efb3e861eaf26c32a93cc4ebebc5ae35c127f89a3dc26a328623bd4fc3e6`, 69 files, 594 360 bytes; the owner said yes to it (D-129 point 2). **Never build it again** (lesson 167): check its SHA-256 first, and stop if it differs.
- `publish.yml` takes the file name from the tag and still holds 1.0.0's SHA-256 (`VSIX_SHA256`); its Open VSX step publishes by Trusted Publishing when the version is not there yet.
- Open VSX's namespace `assistantcabinet` is owned and verified (issue #17793, D-129 point 4); the trusted publisher is **not registered yet**.

## Steps

1. **Open VSX's trusted publisher, by the owner's clicks:** on open-vsx.org, **Settings > Trusted Publishers** (read the page as it is first, lesson 168): the repository `dekpo/AssistantCabinetCoder`, the workflow `publish.yml`, the environment `publish`. A screenshot of the saved entry, checked by the agent.
2. **`publish.yml`:** `VSIX_SHA256` set to `eca2efb3...c3e6` (the editing tool only, lesson 161), the whole file shown to the owner, her yes; her commit and push (full commands in one block).
3. **Her tag and her release:** the tag `v1.1.0` on that commit, the GitHub release with the file attached (full commands in one block, `gh release create`).
4. **The run:** the agent reads it (`gh run view`): the SHA-256 checked, the Marketplace published, Open VSX published by Trusted Publishing. If Open VSX's step fails, nothing by token without the owner's yes.
5. **Checks:** the file downloaded back from each store has the same SHA-256; each store's page shows 1.1.0 (the Marketplace may take about an hour to index, D-127).
6. **Records:** the run record in `docs/human-tests/P9a-after-release.md` (a section "Published"), the next free decision, `docs/handoffs/DESKTOP.md` if a store address or the identifier changed (they should not). Then her merges: this branch into `develop`, then `develop` into `main`.

Next: `docs/SESSION/SESSION-M0-mission-bench.md`.
