# Prompt for the desktop project: read aloud for the coding extension

> To launch in a new chat tab **of the project `AssistantCabinetDesktop`**, when its plan allows it. Written on 20 December 2026 by the extension project, which changed nothing there. The desktop's own rules and plan win over this file.

## The request

Read `docs/handoffs/DESKTOP.md` section 19 of the repository `AssistantCabinetCoder`, beside this one (read only). The owner wished on 20 December 2026 that the VS Code extension reads aloud, with this application's voices, the agent's finished answers and short alerts when the user is needed.

## What was read in your code at `a8095d60`, to check again

- `plugin/protocol.rs`: `Verb::open_to` opens to `ClientKind::Coding` only `hello`, `status`, `app.show`, `cancel`, `speech.start`, `speech.stop`, `table.compute`.
- `speech/speakable*.rs` and the shell `speech_prepare_reading`: Markdown to items of speech and notes (`code_omitted`, `table_omitted`), file names said as words; rule packs in `resources/speech/rules/`.
- `docs/SPEECH.md` section 7.4 (read-aloud), `docs/DECISIONS.md` SC-1 to SC-6 (automatic reading allowed as a setting, off by default).

## Suggested tasks

1. Answer the three questions of section 19 in `docs/handoffs/CODER-EXTENSION.md`, in a new section, with the contract of the verb, its capability, its events, its codes and its bounds. **This alone unblocks the extension's lot P8n.**
2. The alert codes, said in the user's language from your catalogues: `edit_waiting`, `command_waiting`, `question_waiting`, `work_ended`, `work_failed`, `connection_lost`. Their words are the owner's choice, heard by her.
3. Code said for developers: names cut at capitals, underscores and dots, versions, common acronyms, operators; a fenced block's language in its note. Check by test that the readings of the window do not change.
4. The verb, open to `coding` only, behind the voice master switch, one voice at a time, the window always first, the text never kept nor logged.
5. Contract tests and an example exchange that the extension copies for its scripted application (`test/support/fake-desktop.ts` on its side).

## To ask the owner

Whether this door needs the Workstation licence; the words of the six alerts; whether the application wants a switch of its own for reading in VS Code (recommended: none, the extension's button is the explicit opt-in and the voice master switch stays the application's).
