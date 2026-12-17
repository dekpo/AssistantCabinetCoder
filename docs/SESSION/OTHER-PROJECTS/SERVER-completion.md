# Prompt for the server project: a route for completion while typing

> To launch in a new chat tab **of the project `AssistantCabinetServer`**, after its packages of 20 December 2026. Written on 17 December 2026 by the extension project, which changed nothing there. The server's own rules and plan win over this file.

## The request

Read `docs/handoffs/SERVER.md` section 29 of the repository `AssistantCabinetCoder`, beside this one (read only). Your `docs/IDE-CONTRACT.md` section 6 says that the editor's door does no inline completion: the owner now asks for this gap to be filled, if the speed allows it.

## The measure comes first

**Nothing is built before this table exists**, on the tower and on the Mac:

| Model | Memory | First completion, 30 tokens, 2 000 tokens before the cursor | The same while a conversation runs | Right to the letter, of 50 |
| ----- | ------ | ----------------------------------------------------------- | ---------------------------------- | -------------------------- |

- Only models trained to fill in the middle, with a free licence (your `docs/MODEL-REGISTER.md` rule: a row for each one tried, kept or not).
- The median and the slowest tenth, not one run.
- Can it stay in memory beside the model of the conversations, and what does the conversation lose?

**The rule we propose:** more than about 700 ms for the median on the owner's machines, and the route is not built. An answer "no" with its figures is a good answer.

## If the measure is good

1. The route, its flag in `features`, its entry in the model list, its errors, in `docs/IDE-CONTRACT.md`; the markers of each model family stay on your side.
2. No wait in the line: refused at once when the machine is busy. A request closed by the editor frees the machine at once.
3. No text stored or logged, as everywhere.
4. The answer in your `docs/handoffs/CODER-EXTENSION.md`, in a new section.

## Beside it, small

The questions still open in section 28 of the same file, and whether an embeddings route for editors is thinkable later (nothing is asked now).
