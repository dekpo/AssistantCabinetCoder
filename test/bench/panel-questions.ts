/**
 * Lot L02 (D-146): the panel's eleven questions of the bench's tasks 1 to 11, asked twice in a
 * trial (the "22 panel questions"). Moved here from `context-bench.ts`, text for text, so that the
 * list of the exams (`exams.ts`) can read them without starting the bench.
 */
export const PANEL_QUESTIONS: readonly string[] = [
  "Where is the setting IDE_OVERFLOW_CHARS_PER_TOKEN read, and what is its default value? Give the file and the line.",
  "How does the gateway refuse a chat request of the editor surface that certainly overflows the model's window? Name the file and the function, and explain the computation in a few sentences.",
  "What did decision D-101 decide? It is in docs/DECISIONS.md. Summarise it in three points.",
  "List the route paths mounted under /ide/v1 and, for each, the Python file that defines it.",
  "Read the whole file docs/USER-GUIDE.md, part by part from its first line to its last, and list the titles of its chapters (the lines that start with a single #).",
  "In the Rust file apps/desktop/src-tauri/src/tabular_answer.rs, find the public function without_the_model. Give its line number and explain in two sentences what it returns.",
  "The front end calls the backend command knowledge_merge. Name the TypeScript function that calls it and the Rust function that implements it, each with its file and line, and the function the Rust one delegates to.",
  "Which test files in apps/desktop/src-tauri/tests have a name that starts with knowledge_ and ends with _walk.rs? Give the complete list.",
  "Where is the Rust struct SlotGuard defined (file and line), and what happens when a SlotGuard is dropped?",
  "List every public struct and public enum of the file apps/desktop/src-tauri/src/index_store.rs (about 3 250 lines), each with its line number.",
  "List every file under apps/desktop/src-tauri that calls a function named open_index (not open_index_in). Give the complete list of files.",
];
