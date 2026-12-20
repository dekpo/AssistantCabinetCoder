# Lot P8l: the agent sees the page it made

> **Carried by `docs/SESSION/SESSION-P8-night.md` (D-101) if the night reaches it, on the branch `feat/p8-night`:** that file wins over this one for the launch, the branch and what was to be decided with the owner.
>
> **Launched if time allows before the release** (group D of D-090), once P7g and P8d are merged into `develop`. It needs a model that sees. Written on 17 December 2026.

Branch: `feat/p8l-see-the-page`, from `develop`. Version: the next minor one. Estimate: 8 hours, and 15 minutes of test.

## Goal and why

An agent that writes a page without seeing it lets a button fall out of the screen. The large assistants drive a browser (line W5 of `docs/AUDIT-FEATURES.md` section 10.1). A first step is enough for a lot: one picture of the page, at two widths, looked at by the model.

## The idea: the browser that is already there

Edge is on every Windows computer, Chrome on many Macs; both make a picture from a command line (`--headless --screenshot=<file> --window-size=<w>,<h> <address>`). So the picture is a **command in the visible terminal, with its card**, and no rule changes: the extension starts no process itself and opens no connection. **To check first on both systems**, in PowerShell, Git Bash and zsh: the exact words, the exit code, the wait for a page drawn by a script.

## Facts

- `view_image` gives a picture of the project to a model that sees; P4m measured which models do (D-071). Task 26 of the bench reads a screen.
- The page may be a file or `http://localhost:...`, whose server runs in the background (P7g).
- Pictures of a page made from the user's data hold that data: they stay on the machine, outside the project, and leave it only towards the configured server.

## Tasks

1. The finding above, written with its date. If a browser cannot be found or asked so: the lot stops, and the user's own screenshot pasted in the panel stays the way.
2. **One tool, `look_at_page`** (a path of the project or a `localhost` address, a width: 360, 768 or 1280). Any other address is refused: the web is P7d's. The card shows the whole command.
3. The browser with an empty profile of its own, in a temporary folder removed after: never the user's, with its sessions.
4. The picture goes to the model as `view_image`'s does, bounded in size, and is shown in the thread (P4i's viewer opens it).
5. A model that does not see: the tool is not offered, and the panel says once which model of the list does.
6. The skill `design-interface` names the tool: look at two widths, compare with what was asked, correct at most twice.
7. Security: the text in a picture is material. README, decision, lessons, human test.

## The measure

Five pages with one visible fault each (a text cut, an overlap, a contrast, a broken small screen, a missing picture), the models that see, five runs each: found without the picture, found with it. Kept if it finds at least twice as many.

## To decide with the owner at the start

Each picture asks (recommended for the first version), or it may enter the command list.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
