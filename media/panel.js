/* global acquireVsCodeApi, document, window, setTimeout, clearTimeout, setInterval, clearInterval */
/**
 * The chat panel's webview. Plain JavaScript, no framework, no build step, no network: it talks to
 * the extension with postMessage only. It holds no sentence of its own (the labels come from the
 * extension) and keeps nothing: the extension redraws it whenever it is shown again.
 * Every element is built with createElement and every text is set with textContent, so nothing
 * the model or the user writes can become markup. Icons are copied from the page's hidden
 * `#icons`, `#tool-icons` and `#code-icons` elements, drawn by `src/page.ts`.
 * Layout: a header (the conversation's title, then the New and History icons), the conversation,
 * and the composer (an input that grows with its text, then the model and the send or stop button).
 */
(function () {
  "use strict";

  const vscode = acquireVsCodeApi();
  const DRAFT_DELAY_MS = 300;
  const NEAR_BOTTOM_PX = 48;

  let labels = {};
  let maxChars = 0;
  let tooLongSentence = "";
  let state = undefined;
  let showingHistory = false;
  let ticker = undefined;
  let draftTimer = undefined;
  let turnNodes = [];
  let phaseNode = undefined;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function label(key) {
    return typeof labels[key] === "string" ? labels[key] : "";
  }

  // The page's icons, copied on demand: the panel's own, those of the tools, those of code blocks.
  const iconSources = [
    document.getElementById("icons"),
    document.getElementById("tool-icons"),
    document.getElementById("code-icons"),
  ];

  function icon(name) {
    for (const source of iconSources) {
      const children = source ? source.children : [];
      for (let index = 0; index < children.length; index++) {
        const candidate = children[index];
        if (candidate.getAttribute && candidate.getAttribute("data-icon") === name) {
          return candidate.cloneNode(true);
        }
      }
    }
    return el("span", "icon-missing");
  }

  /** Puts an icon in a button, with its label as tooltip and for screen readers. */
  function setIcon(button, name, key) {
    if (button.iconName !== name) {
      button.replaceChildren(icon(name));
      button.iconName = name;
    }
    button.title = label(key);
    button.setAttribute("aria-label", label(key));
    button.setAttribute("data-action", name);
  }

  // The skeleton, built once.
  const app = document.getElementById("app");
  const header = el("div", "header");
  const titleView = el("div", "title");
  const newButton = el("button", "icon-button new");
  const historyButton = el("button", "icon-button history-toggle");
  header.append(titleView, newButton, historyButton);
  const notice = el("div", "notice");
  const historyView = el("div", "history");
  const turnsView = el("div", "turns");
  const toolsNote = el("div", "tools-note");
  const localError = el("div", "local-error");
  const composer = el("div", "composer");
  const input = el("textarea", "input");
  input.rows = 1;
  const toolbar = el("div", "toolbar");
  const modelSelect = el("select", "model");
  const spacer = el("div", "spacer");
  const sendButton = el("button", "send");
  toolbar.append(modelSelect, spacer, sendButton);
  composer.append(input, toolbar);
  app.append(header, notice, historyView, turnsView, toolsNote, localError, composer);

  function busy() {
    return state !== undefined && state.phase !== "idle";
  }

  function post(message) {
    vscode.postMessage(message);
  }

  /** The input grows with its text, up to the stylesheet's maximum height. */
  function fitInput() {
    if (!input.style) {
      return;
    }
    input.style.height = "auto";
    input.style.height = input.scrollHeight + "px";
  }

  // Blocks of an answer, as the extension's renderer built them.
  function appendInline(parent, parts, depth) {
    for (const part of parts || []) {
      if (part.kind === "text") {
        parent.append(document.createTextNode(part.text));
      } else if (part.kind === "code") {
        parent.append(el("code", "inline-code", part.text));
      } else if ((part.kind === "bold" || part.kind === "italic") && depth < 4) {
        const node = el(part.kind === "bold" ? "strong" : "em");
        appendInline(node, part.children, depth + 1);
        parent.append(node);
      }
    }
  }

  const ALIGNS = ["left", "center", "right"];

  /** One row of a table: a cell per column, with its inline marks and its column's alignment. */
  function rowNode(cells, align, tag) {
    const row = el("tr");
    const count = Array.isArray(align) ? align.length : 0;
    for (let column = 0; column < count; column++) {
      const cell = el(tag, ALIGNS.indexOf(align[column]) >= 0 ? "align-" + align[column] : "");
      appendInline(cell, Array.isArray(cells) ? cells[column] : [], 0);
      row.append(cell);
    }
    return row;
  }

  /** A table, in a frame that scrolls sideways when it is wider than the panel. */
  function tableNode(block) {
    const wrapper = el("div", "table-wrap");
    const table = el("table");
    const head = el("thead");
    head.append(rowNode(block.header, block.align, "th"));
    const body = el("tbody");
    for (const cells of block.rows || []) {
      body.append(rowNode(cells, block.align, "td"));
    }
    table.append(head, body);
    wrapper.append(table);
    return wrapper;
  }

  const COPIED_MS = 1500;

  /**
   * The copy icon of a code block. The click names the block by the turn's index and the block's
   * rank among that answer's code blocks; the extension copies its own text, never this page's.
   */
  function copyButton(turnIndex, codeIndex) {
    const button = el("button", "icon-button copy-code");
    setIcon(button, "copy", "copy");
    button.addEventListener("click", function () {
      post({ type: "copyCode", turn: turnIndex, block: codeIndex });
      setIcon(button, "accept", "copied");
      setTimeout(function () {
        setIcon(button, "copy", "copy");
      }, COPIED_MS);
    });
    return button;
  }

  /** `place` counts the code blocks of one answer: `{ turn, code }`. */
  function blockNode(block, place) {
    if (block.kind === "table") {
      return tableNode(block);
    }
    if (block.kind === "heading") {
      const level = Math.min(6, Math.max(1, Number(block.level) || 1));
      const node = el("h" + level);
      appendInline(node, block.inlines, 0);
      return node;
    }
    if (block.kind === "list") {
      const node = el(block.ordered ? "ol" : "ul");
      if (block.ordered && Number.isInteger(block.start)) {
        node.start = block.start;
      }
      for (const item of block.items || []) {
        const indent = Math.min(4, Math.max(0, Number(item.indent) || 0));
        const li = el("li", "indent-" + indent);
        appendInline(li, item.inlines, 0);
        node.append(li);
      }
      return node;
    }
    if (block.kind === "code") {
      const wrapper = el("div", "code-block");
      const bar = el("div", "code-bar");
      if (block.language) {
        bar.append(el("span", "code-language", block.language));
      }
      if (place && Number.isInteger(place.turn)) {
        bar.append(copyButton(place.turn, place.code));
        place.code += 1;
      }
      wrapper.append(bar);
      const pre = el("pre");
      pre.append(el("code", undefined, block.text));
      wrapper.append(pre);
      return wrapper;
    }
    const paragraph = el("p");
    appendInline(paragraph, block.inlines, 0);
    return paragraph;
  }

  const NOTES = {
    stoppedReading: "stoppedReading",
    stoppedAnswering: "stoppedAnswering",
    interrupted: "interrupted",
    lengthReached: "lengthReached",
    stepLimit: "stepLimit",
  };

  const TOOL_ICON_NAMES = ["read", "list", "search", "edit", "tool"];
  const CALL_STATUSES = [
    "running",
    "awaiting",
    "done",
    "failed",
    "accepted",
    "rejected",
    "stopped",
  ];

  /** An icon button of a change waiting for the user's decision. */
  function decisionButton(name, key, type) {
    const button = el("button", "icon-button decision " + name);
    setIcon(button, name, key);
    button.addEventListener("click", function () {
      post({ type: type });
    });
    return button;
  }

  /** One tool call: its icon, its verb and its path or query, a note, and the decision buttons. */
  function callNode(call) {
    const status = CALL_STATUSES.indexOf(call.status) >= 0 ? call.status : "running";
    const node = el("div", "tool-call " + status);
    const iconName = TOOL_ICON_NAMES.indexOf(call.icon) >= 0 ? call.icon : "tool";
    const mark = el("span", "tool-icon");
    mark.append(icon(iconName));
    node.append(mark, el("span", "tool-label", call.label), el("span", "tool-target", call.target));
    if (call.note) {
      node.append(el("span", "tool-note", call.note));
    }
    if (status === "awaiting") {
      const actions = el("span", "decisions");
      actions.append(
        decisionButton("diff", "showDiff", "showDiff"),
        decisionButton("reject", "reject", "rejectEdit"),
        decisionButton("accept", "accept", "acceptEdit"),
      );
      node.append(actions);
    }
    return node;
  }

  function appendBlocks(body, blocks, place) {
    for (const block of blocks || []) {
      body.append(blockNode(block, place));
    }
  }

  /** One turn; `index` is its place in the conversation, which names its code blocks. */
  function turnNode(turn, index) {
    if (turn.role === "user") {
      const node = el("div", "turn user");
      node.append(el("div", "user-text", turn.text));
      return node;
    }
    const node = el("div", "turn assistant" + (turn.pending ? " pending" : ""));
    node.title = turn.model;
    const body = el("div", "answer");
    // The steps' code blocks come first, in the order the extension counts them.
    const place = { turn: index, code: 0 };
    for (const round of turn.steps || []) {
      appendBlocks(body, round.blocks, place);
      const calls = el("div", "tool-calls");
      for (const call of round.calls || []) {
        calls.append(callNode(call));
      }
      body.append(calls);
    }
    appendBlocks(body, turn.blocks, place);
    node.append(body);
    if (turn.pending) {
      const phase = el("div", "phase");
      phase.append(el("span", "pulse"), el("span", "phase-text"));
      node.append(phase);
      phaseNode = phase;
    }
    if (NOTES[turn.note]) {
      node.append(el("div", "note", label(NOTES[turn.note])));
    }
    if (turn.failure) {
      node.append(el("div", "failure", turn.failure));
    }
    return node;
  }

  function nearBottom() {
    return turnsView.scrollHeight - turnsView.scrollTop - turnsView.clientHeight < NEAR_BOTTOM_PX;
  }

  function scrollToEnd() {
    turnsView.scrollTop = turnsView.scrollHeight;
  }

  function drawTurns() {
    const follow = nearBottom();
    turnsView.replaceChildren();
    turnNodes = [];
    phaseNode = undefined;
    for (let index = 0; index < state.turns.length; index++) {
      const node = turnNode(state.turns[index], index);
      turnNodes.push(node);
      turnsView.append(node);
    }
    if (follow || busy()) {
      scrollToEnd();
    }
  }

  function drawTitle() {
    let title = "";
    if (showingHistory) {
      title = label("history");
    } else {
      for (const entry of state.history) {
        if (entry.id === state.conversationId) {
          title = entry.title || label("untitled");
        }
      }
    }
    titleView.textContent = title;
    titleView.title = title;
  }

  function drawHistory() {
    historyView.replaceChildren();
    historyView.hidden = !showingHistory;
    if (!showingHistory) {
      return;
    }
    if (state.history.length === 0) {
      historyView.append(el("div", "empty", label("historyEmpty")));
    }
    for (const entry of state.history) {
      const row = el("div", "entry" + (entry.id === state.conversationId ? " current" : ""));
      const open = el("button", "entry-open");
      open.append(
        el("span", "entry-title", entry.title || label("untitled")),
        el("span", "entry-date", new Date(entry.updatedAt).toLocaleString()),
      );
      open.disabled = busy();
      open.addEventListener("click", function () {
        showingHistory = false;
        post({ type: "openConversation", id: entry.id });
      });
      const remove = el("button", "icon-button entry-delete");
      setIcon(remove, "delete", "delete");
      remove.disabled = busy();
      remove.addEventListener("click", function () {
        post({ type: "deleteConversation", id: entry.id });
      });
      row.append(open, remove);
      historyView.append(row);
    }
  }

  function drawModels() {
    modelSelect.replaceChildren();
    if (state.models.length === 0) {
      const option = el("option", undefined, label("noModel"));
      option.value = "";
      modelSelect.append(option);
    }
    for (const model of state.models) {
      const option = el("option", undefined, model);
      option.value = model;
      option.selected = model === state.model;
      modelSelect.append(option);
    }
    modelSelect.disabled = busy() || state.models.length === 0;
    modelSelect.title = label("model");
    modelSelect.setAttribute("aria-label", label("model"));
  }

  /** The phase and its seconds, inside the answer that is coming. */
  function drawPhase() {
    if (phaseNode === undefined) {
      return;
    }
    const text = phaseNode.children[1];
    if (!busy()) {
      phaseNode.hidden = true;
      return;
    }
    const elapsed =
      typeof state.since === "number"
        ? Math.max(0, Math.floor((Date.now() - state.since) / 1000))
        : 0;
    const PHASE_LABELS = {
      reading: "reading",
      answering: "answering",
      tool: "runningTool",
      approval: "awaitingDecision",
    };
    const phase = PHASE_LABELS[state.phase] ? state.phase : "answering";
    phaseNode.hidden = false;
    phaseNode.className = "phase " + phase;
    text.textContent = label(PHASE_LABELS[phase]) + " (" + elapsed + " " + label("seconds") + ")";
  }

  function drawSendButton() {
    if (busy()) {
      setIcon(sendButton, "stop", "stop");
      sendButton.disabled = false;
    } else {
      setIcon(sendButton, "send", "send");
      sendButton.disabled = input.value.trim() === "";
    }
    sendButton.classList.toggle("stop", busy());
  }

  function drawControls() {
    drawSendButton();
    setIcon(newButton, "new", "newConversation");
    newButton.disabled = busy();
    setIcon(
      historyButton,
      showingHistory ? "back" : "history",
      showingHistory ? "back" : "history",
    );
    historyButton.disabled = busy() && !showingHistory;
    input.placeholder = label("placeholder");
    input.setAttribute("aria-label", label("placeholder"));
    notice.textContent = state.notice || "";
    notice.hidden = !state.notice;
    toolsNote.textContent = state.toolsNote || "";
    toolsNote.hidden = !state.toolsNote;
    if (busy() && ticker === undefined) {
      ticker = setInterval(drawPhase, 1000);
    } else if (!busy() && ticker !== undefined) {
      clearInterval(ticker);
      ticker = undefined;
    }
    drawPhase();
  }

  function drawAll() {
    if (state === undefined) {
      return;
    }
    drawModels();
    drawHistory();
    drawTurns();
    drawTitle();
    drawControls();
  }

  function onState(next) {
    state = next;
    if (typeof next.draft === "string") {
      input.value = next.draft;
      fitInput();
    }
    drawAll();
  }

  function onAnswer(message) {
    if (state === undefined) {
      return;
    }
    state.turns[message.index] = message.turn;
    state.phase = message.phase;
    const follow = nearBottom();
    const node = turnNode(message.turn, message.index);
    const old = turnNodes[message.index];
    if (old) {
      old.replaceWith(node);
      turnNodes[message.index] = node;
    } else {
      drawTurns();
    }
    if (follow) {
      scrollToEnd();
    }
    drawControls();
  }

  function showLocalError(text) {
    localError.textContent = text;
    localError.hidden = text === "";
  }

  function sendDraft() {
    clearTimeout(draftTimer);
    draftTimer = undefined;
    post({ type: "draft", text: input.value.slice(0, maxChars || undefined) });
  }

  function submit() {
    if (busy()) {
      post({ type: "stop" });
      return;
    }
    const text = input.value;
    if (text.trim() === "") {
      return;
    }
    if (maxChars > 0 && text.length > maxChars) {
      showLocalError(tooLongSentence);
      return;
    }
    showLocalError("");
    post({ type: "send", text: text });
    input.value = "";
    fitInput();
    sendDraft();
  }

  sendButton.addEventListener("click", submit);
  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!busy()) {
        submit();
      }
    }
  });
  input.addEventListener("input", function () {
    showLocalError("");
    fitInput();
    if (state !== undefined) {
      drawSendButton();
    }
    clearTimeout(draftTimer);
    draftTimer = setTimeout(sendDraft, DRAFT_DELAY_MS);
  });
  composer.addEventListener("click", function (event) {
    if (event.target === composer || event.target === toolbar || event.target === spacer) {
      input.focus();
    }
  });
  newButton.addEventListener("click", function () {
    showingHistory = false;
    post({ type: "newConversation" });
  });
  historyButton.addEventListener("click", function () {
    showingHistory = !showingHistory;
    drawAll();
  });
  modelSelect.addEventListener("change", function () {
    if (modelSelect.value !== "") {
      post({ type: "selectModel", model: modelSelect.value });
    }
  });

  window.addEventListener("message", function (event) {
    const message = event.data;
    if (typeof message !== "object" || message === null) {
      return;
    }
    if (message.type === "labels") {
      labels = message.labels || {};
      maxChars = Number(message.maxChars) || 0;
      tooLongSentence = String(message.tooLong || "");
      drawAll();
    } else if (message.type === "state") {
      onState(message.state);
    } else if (message.type === "answer") {
      onAnswer(message);
    }
  });

  showLocalError("");
  notice.hidden = true;
  toolsNote.hidden = true;
  historyView.hidden = true;
  post({ type: "ready" });
})();
