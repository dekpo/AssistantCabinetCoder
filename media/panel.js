/* global acquireVsCodeApi, document, window, setTimeout, clearTimeout, setInterval, clearInterval,
   atob, btoa, Blob, createImageBitmap, ResizeObserver */
/**
 * The chat panel's webview. Plain JavaScript, no framework, no build step, no network: it talks to
 * the extension with postMessage only. It holds no sentence of its own (the labels come from the
 * extension) and keeps nothing: the extension redraws it whenever it is shown again.
 * Every element is built with createElement and every text is set with textContent, so nothing
 * the model or the user writes can become markup. Icons are copied from the page's hidden
 * `#icons`, `#tool-icons`, `#code-icons` and `#image-icons` elements, drawn by `src/page.ts`.
 * Layout: a header (the conversation's title, then the New and History icons), the conversation,
 * the images waiting to be sent, and the composer (an input that grows with its text, then the
 * attach button, the model and the send or stop button).
 * Images (Lot P2a): a pasted image is read here and posted as base64 text, which the extension
 * checks again; the attach button asks the extension, which opens the editor's file dialog. An
 * image is drawn on a canvas from its bytes (no address, so the page's policy stays closed); the
 * bytes are kept in memory only while a state shows the image.
 * The enlarged view (Lot P4i, D-072): a click on an image opens it over the whole panel, drawn on a
 * canvas from the same bytes; nothing is asked of the extension, written or logged.
 */
(function () {
  "use strict";

  const vscode = acquireVsCodeApi();
  const DRAFT_DELAY_MS = 300;
  const NEAR_BOTTOM_PX = 48;

  let labels = {};
  let maxChars = 0;
  let maxImageBytes = 0;
  let tooLongSentence = "";
  // The bytes of the images a state shows, by key: { mediaType, data, bitmap, failed, waiting }.
  const imageCache = new Map();
  const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  const TURN_THUMB_PX = 96;
  const COMPOSER_THUMB_PX = 48;
  // Lot P4i: the enlarged image's canvas is never larger than this (about 64 MB of memory).
  const VIEWER_MAX_SIDE = 16384;
  const VIEWER_MAX_PIXELS = 16777216;
  let state = undefined;
  let showingHistory = false;
  let ticker = undefined;
  let draftTimer = undefined;
  let turnNodes = [];
  let phaseNode = undefined;
  // Lot P2s: the word last given to the screen readers' live region.
  let announced = "";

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
    document.getElementById("image-icons"),
    document.getElementById("mode-icons"),
    document.getElementById("voice-icons"),
    document.getElementById("speaker-icons"),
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
  // Lot P4e (D-069): the conversation tabs, inside the title's place, which they replace once the
  // extension sends the strip (one line: it scrolls sideways and never wraps).
  const tabsView = el("div", "tabs");
  tabsView.setAttribute("role", "tablist");
  const notice = el("div", "notice");
  const historyView = el("div", "history");
  // Lot P7e: the search in the titles, from a list long enough to need one.
  const HISTORY_SEARCH_FROM = 8;
  const historySearch = el("input", "history-search");
  historySearch.type = "text";
  const historyNone = el("div", "empty");
  let historyRows = [];
  const turnsView = el("div", "turns");
  const toolsNote = el("div", "tools-note");
  // Lot P2d: which project memory file the agent reads.
  const memoryNote = el("div", "memory-note");
  // Lot P5b (D-073): why this window runs no command, and the commands that run without a question.
  const commandsNote = el("div", "tools-note commands-note");
  commandsNote.hidden = true;
  const commandListView = el("div", "command-list-view");
  commandListView.hidden = true;
  const filesView = el("div", "changed-view");
  filesView.hidden = true;
  const localError = el("div", "local-error");
  const composer = el("div", "composer");
  const input = el("textarea", "input");
  input.rows = 1;
  const toolbar = el("div", "toolbar");
  const attachButton = el("button", "attach");
  const modelSelect = el("select", "model");
  const spacer = el("div", "spacer");
  // Lot P2b: the share of the model's window the last request used, inside the spacer.
  const fillView = el("span", "context-fill");
  // Lot P2t: the mode's chip, at the end of the spacer, so beside the send button.
  const modeChip = el("button", "mode-chip");
  modeChip.setAttribute("aria-haspopup", "menu");
  modeChip.setAttribute("aria-expanded", "false");
  // Lot P3: the role's chip, after the mode's, shown only when the server publishes roles.
  const roleChip = el("button", "role-chip");
  roleChip.setAttribute("aria-haspopup", "menu");
  roleChip.setAttribute("aria-expanded", "false");
  roleChip.hidden = true;
  // Lot P6b: the dictation's microphone, at the end of the spacer, so beside the send button.
  const micButton = el("button", "mic");
  // Lot P8n (D-113): the speaker, after the role's chip, shown once the desktop application reads
  // aloud for this window (or the user turned it on).
  const speakerButton = el("button", "speaker");
  speakerButton.hidden = true;
  spacer.append(fillView, modeChip, roleChip, speakerButton, micButton);
  const sendButton = el("button", "send");
  toolbar.append(attachButton, modelSelect, spacer, sendButton);
  // Lot P2t: the menu of the modes opens above the composer, over the conversation: it takes no
  // room from it.
  const modeMenu = el("div", "mode-menu");
  modeMenu.setAttribute("role", "menu");
  modeMenu.hidden = true;
  // Lot P3: the role menu, built and placed as the mode menu.
  const roleMenu = el("div", "role-menu");
  roleMenu.setAttribute("role", "menu");
  roleMenu.hidden = true;
  // Lot P2f (D-062): the menu of the @ references, built and placed as the mode menu.
  const mentionMenu = el("div", "mention-menu");
  mentionMenu.setAttribute("role", "listbox");
  mentionMenu.id = "mention-menu";
  mentionMenu.hidden = true;
  input.setAttribute("aria-haspopup", "listbox");
  input.setAttribute("aria-controls", "mention-menu");
  input.setAttribute("aria-expanded", "false");
  composer.append(input, toolbar, modeMenu, roleMenu, mentionMenu);
  // Lot P2f: the draft's references, as small marks, beside the images waiting.
  const mentionsView = el("div", "mentions-line");
  mentionsView.hidden = true;
  // Lot P2g: the editor's context that goes with the next message, as a pill with its X.
  const contextView = el("div", "context-line");
  contextView.hidden = true;
  // Lot P2g: over the whole view while a drag of files is over it; it takes no room.
  const dropOverlay = el("div", "drop-overlay");
  dropOverlay.hidden = true;
  const attachmentsView = el("div", "attachments");
  // Lot P4d (D-068): the line that holds a message too long for the window, with Send anyway.
  const heldView = el("div", "held-line");
  heldView.hidden = true;
  // Lot P4d: the note that says invisible characters were taken out of a paste.
  const pasteNote = el("div", "paste-note");
  pasteNote.hidden = true;
  // Lot P6b: where the dictation stands: the loudness, the seconds, what to do; then its note.
  const dictationView = el("div", "dictation-line");
  dictationView.hidden = true;
  // Lot P4d: the messages typed while the agent works, each with Edit, Remove and Send now.
  const queueView = el("div", "queue");
  queueView.setAttribute("role", "list");
  queueView.hidden = true;
  // Lot P7g (D-091): the window's commands in the background, each with Show and Stop.
  const backgroundView = el("div", "background-line");
  backgroundView.setAttribute("role", "list");
  backgroundView.hidden = true;
  let backgroundClocks = [];
  // Lot P2s: a live region, out of sight, that names the phase to screen readers when it changes.
  const statusView = el("div", "sr-status");
  statusView.setAttribute("role", "status");
  statusView.setAttribute("aria-live", "polite");
  // Lot P4i (D-072): the enlarged image, over the whole panel. Built once, outside what a state
  // redraws: a bar (previous, the place, next, close), then the stage with the image.
  const viewer = el("div", "viewer");
  viewer.setAttribute("role", "dialog");
  viewer.setAttribute("aria-modal", "true");
  viewer.setAttribute("tabindex", "-1");
  viewer.hidden = true;
  const viewerBar = el("div", "viewer-bar");
  const viewerPrevious = el("button", "icon-button viewer-previous");
  const viewerPlace = el("span", "viewer-place");
  viewerPlace.setAttribute("aria-live", "polite");
  const viewerNext = el("button", "icon-button viewer-next");
  const viewerClose = el("button", "icon-button viewer-close");
  viewerBar.append(viewerPrevious, viewerPlace, viewerNext, viewerClose);
  const viewerStage = el("div", "viewer-stage");
  const viewerPicture = el("button", "viewer-picture");
  const viewerCanvas = el("canvas", "viewer-canvas");
  viewerPicture.append(viewerCanvas);
  const viewerMessage = el("div", "viewer-message");
  viewerStage.append(viewerPicture, viewerMessage);
  viewer.append(viewerBar, viewerStage);
  app.append(
    header,
    notice,
    historyView,
    turnsView,
    toolsNote,
    memoryNote,
    commandsNote,
    commandListView,
    filesView,
    localError,
    heldView,
    pasteNote,
    queueView,
    backgroundView,
    contextView,
    mentionsView,
    attachmentsView,
    dictationView,
    composer,
    statusView,
    viewer,
    dropOverlay,
  );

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

  // Images (Lot P2a).
  function canDrawImages() {
    return (
      typeof createImageBitmap === "function" &&
      typeof atob === "function" &&
      typeof Blob === "function"
    );
  }

  function screenRatio() {
    return (window && window.devicePixelRatio) || 1;
  }

  /**
   * Draws a decoded image on a thumbnail's canvas, `size` pixels high, keeping its shape: an image
   * much wider than high (or the reverse) is cut to the frame around its middle, never squeezed.
   */
  function drawBitmap(canvas, bitmap, size) {
    const ratio = screenRatio();
    const width = Math.max(
      16,
      Math.min(size * 3, Math.round((bitmap.width * size) / Math.max(1, bitmap.height))),
    );
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(size * ratio);
    canvas.style.width = width + "px";
    canvas.style.height = size + "px";
    const context = canvas.getContext ? canvas.getContext("2d") : null;
    if (context) {
      const scale = Math.max(width / bitmap.width, size / bitmap.height);
      const cutWidth = Math.min(bitmap.width, width / scale);
      const cutHeight = Math.min(bitmap.height, size / scale);
      context.drawImage(
        bitmap,
        (bitmap.width - cutWidth) / 2,
        (bitmap.height - cutHeight) / 2,
        cutWidth,
        cutHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    }
  }

  /**
   * Decodes an image once; `ready` gets its bitmap, or `undefined` when it cannot be decoded (at
   * once when that is already known). An image no longer shown calls nobody back.
   */
  function decode(entry, ready) {
    if (entry.bitmap || entry.failed) {
      ready(entry.bitmap);
      return;
    }
    entry.waiting.push(ready);
    if (entry.decoding) {
      return;
    }
    entry.decoding = true;
    const answer = function () {
      const waiting = entry.waiting;
      entry.waiting = [];
      for (const callback of waiting) {
        callback(entry.bitmap);
      }
    };
    const done = function (bitmap) {
      if (entry.dropped) {
        closeBitmap(bitmap);
        return;
      }
      entry.bitmap = bitmap;
      answer();
    };
    const failed = function () {
      entry.failed = true;
      answer();
    };
    try {
      const binary = atob(entry.data);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index++) {
        bytes[index] = binary.charCodeAt(index);
      }
      createImageBitmap(new Blob([bytes], { type: entry.mediaType })).then(done, failed);
    } catch {
      failed();
    }
  }

  function closeBitmap(bitmap) {
    if (bitmap && bitmap.close) {
      bitmap.close();
    }
  }

  /** Forgets an image's bytes; a decoding still on its way is closed when it arrives. */
  function dropImage(key) {
    const entry = imageCache.get(key);
    if (entry !== undefined) {
      entry.dropped = true;
      entry.waiting = [];
      closeBitmap(entry.bitmap);
      imageCache.delete(key);
    }
  }

  /** Draws a thumbnail as soon as its image is decoded. */
  function paint(canvas, entry, size) {
    decode(entry, function (bitmap) {
      if (bitmap) {
        drawBitmap(canvas, bitmap, size);
      } else {
        canvas.classList.toggle("failed", true);
      }
    });
  }

  // Lot P4i: the buttons of the images drawn, by key: the focus goes back to them.
  const thumbButtons = new Map();

  /** The text of an image's place among those it is walked with, for example "2 of 5". */
  function placeText(at, total) {
    return label("viewerPlace")
      .replace("{n}", String(at + 1))
      .replace("{total}", String(total));
  }

  /**
   * Lot P4i: the image at `at` of `images` as a button that enlarges it. `turn` is the place of
   * its message, or `undefined` for the images waiting to be sent.
   */
  function thumbButton(images, at, size, turn) {
    const image = images[at];
    const button = el("button", "thumb-button");
    button.title = label("enlargeImage");
    button.setAttribute(
      "aria-label",
      label("enlargeImage") + (images.length > 1 ? ", " + placeText(at, images.length) : ""),
    );
    button.append(thumbnail(image, size));
    button.addEventListener("click", function () {
      openViewer(turn, image.key);
    });
    thumbButtons.set(image.key, button);
    return button;
  }

  /** An image of a message or of the composer: drawn from its bytes, or an icon when it cannot be. */
  function thumbnail(image, size) {
    const entry = image && typeof image.key === "string" ? imageCache.get(image.key) : undefined;
    if (entry === undefined || !canDrawImages()) {
      const chip = el("span", "image-chip" + (entry === undefined ? " missing" : ""));
      chip.append(icon("image"));
      chip.title = label(entry === undefined ? "imageMissing" : "image");
      chip.setAttribute("aria-label", chip.title);
      return chip;
    }
    const canvas = el("canvas", "thumb");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label("image"));
    paint(canvas, entry, size);
    return canvas;
  }

  /** Keeps only the bytes of the images this state shows. */
  function pruneImages() {
    const shown = new Set();
    for (const turn of state.turns) {
      for (const image of (turn.role === "user" && turn.images) || []) {
        shown.add(image.key);
      }
    }
    for (const image of state.attachments || []) {
      shown.add(image.key);
    }
    for (const key of Array.from(imageCache.keys())) {
      if (!shown.has(key)) {
        dropImage(key);
      }
    }
    for (const key of Array.from(thumbButtons.keys())) {
      if (!shown.has(key)) {
        thumbButtons.delete(key);
      }
    }
  }

  function onImages(images) {
    for (const image of Array.isArray(images) ? images : []) {
      if (
        image &&
        typeof image.key === "string" &&
        typeof image.data === "string" &&
        IMAGE_TYPES.indexOf(image.mediaType) >= 0
      ) {
        // The same key sent again (another tab's waiting image): the old bytes are let go.
        dropImage(image.key);
        imageCache.set(image.key, {
          mediaType: image.mediaType,
          data: image.data,
          bitmap: undefined,
          decoding: false,
          failed: false,
          dropped: false,
          waiting: [],
        });
      }
    }
  }

  // Lot P4i: the images waiting as last drawn ({ key, entry } each); `undefined`: nothing drawn yet
  // for this conversation.
  let attachmentsDrawn = undefined;

  /**
   * The images waiting to be sent, each with its remove button, above the composer, on one line
   * that scrolls sideways (Lot P4i). A state that changes none of them leaves the line as it is, so
   * its scroll position, the focus and a click on its way are kept; a new image is brought into view.
   */
  function drawAttachments() {
    const attachments = state.attachments || [];
    const before = attachmentsDrawn;
    const now = attachments.map(function (image) {
      return { key: image.key, entry: imageCache.get(image.key) };
    });
    if (
      before !== undefined &&
      before.length === now.length &&
      now.every(function (one, index) {
        return one.key === before[index].key && one.entry === before[index].entry;
      })
    ) {
      return;
    }
    const added =
      before !== undefined &&
      now.some(function (one) {
        return !before.some(function (old) {
          return old.key === one.key;
        });
      });
    const left = before === undefined ? 0 : attachmentsView.scrollLeft;
    attachmentsDrawn = now;
    attachmentsView.replaceChildren();
    attachmentsView.hidden = attachments.length === 0;
    attachments.forEach(function (image, index) {
      const item = el("div", "attachment");
      const remove = el("button", "icon-button attachment-remove");
      setIcon(remove, "reject", "removeImage");
      remove.addEventListener("click", function () {
        post({ type: "removeAttachment", index: index });
      });
      item.append(thumbButton(attachments, index, COMPOSER_THUMB_PX, undefined), remove);
      attachmentsView.append(item);
    });
    attachmentsView.scrollLeft = added ? attachmentsView.scrollWidth : left;
  }

  // Lot P4i: the lines of images of the messages drawn, by their first image's key.
  const imageRows = new Map();

  /** The images of a message, on one line that scrolls sideways. */
  function userImages(images, turn) {
    const row = el("div", "user-images");
    images.forEach(function (image, at) {
      row.append(thumbButton(images, at, TURN_THUMB_PX, turn));
    });
    imageRows.set(images[0].key, row);
    return row;
  }

  // --- Lot P4i (D-072): the enlarged image --------------------------------------------------------

  /**
   * What the enlarged view shows, or `undefined` while it is closed: `turn` the message's place
   * (`undefined`: the images waiting), `opened` the key it was opened on, `key` the one shown, `at`
   * its place in its group, `entry` its bytes, `real` true at its real size, `drawn` the size drawn,
   * `fits` true when the whole image fits at its real size (`undefined`: not drawn).
   */
  let viewing = undefined;

  /** The images the enlarged view walks through: those of its message, or those waiting. */
  function viewedGroup() {
    if (viewing.turn === undefined) {
      return state.attachments || [];
    }
    const turn = state.turns[viewing.turn];
    return (turn && turn.role === "user" && turn.images) || [];
  }

  /** The rest of the panel takes no key, click or focus while an image is enlarged. */
  function setBehind(behind) {
    for (const part of app.children) {
      if (part === viewer || part === statusView) {
        continue;
      }
      if (behind) {
        part.setAttribute("inert", "");
      } else {
        part.removeAttribute("inert");
      }
    }
  }

  function openViewer(turn, key) {
    viewing = { turn: turn, opened: key, key: key, at: 0, entry: undefined, real: false };
    viewer.setAttribute("aria-label", label("viewerTitle"));
    viewer.hidden = false;
    setBehind(true);
    syncViewer();
    viewer.focus();
  }

  /** Closes the enlarged view; the focus goes back to the image it was opened on. */
  function closeViewer() {
    if (viewing === undefined) {
      return;
    }
    const button = thumbButtons.get(viewing.opened) || thumbButtons.get(viewing.key);
    viewing = undefined;
    viewer.hidden = true;
    setBehind(false);
    // Frees the canvas's memory.
    viewerCanvas.width = 0;
    viewerCanvas.height = 0;
    if (button) {
      button.focus({ preventScroll: true });
    } else {
      input.focus();
    }
  }

  /**
   * Follows the state: the image shown is kept while it is there. An image waiting that leaves
   * gives its place to its neighbour; when the whole group left (sent, another conversation), or
   * when its message did, the view closes.
   */
  function syncViewer() {
    if (viewing === undefined) {
      return;
    }
    const images = viewedGroup();
    let at = images.findIndex(function (image) {
      return image.key === viewing.key;
    });
    if (at < 0 && viewing.turn === undefined) {
      at = Math.min(viewing.at, images.length - 1);
    }
    if (at < 0) {
      closeViewer();
      return;
    }
    showViewed(images, at);
  }

  /** Shows the image at `at` of the group; the same image with the same bytes is not drawn again. */
  function showViewed(images, at) {
    const key = images[at].key;
    const entry = imageCache.get(key);
    const same = viewing.key === key && viewing.drawn !== undefined && viewing.entry === entry;
    if (viewing.key !== key) {
      viewing.real = false;
    }
    viewing.key = key;
    viewing.at = at;
    viewing.entry = entry;
    const several = images.length > 1;
    viewerPlace.textContent = several ? placeText(at, images.length) : "";
    setIcon(viewerPrevious, "back", "viewerPrevious");
    setIcon(viewerNext, "back", "viewerNext");
    setIcon(viewerClose, "reject", "viewerClose");
    viewerPrevious.hidden = !several;
    viewerNext.hidden = !several;
    // At an end the button goes off, by its attribute: `disabled` would lose the keyboard's focus.
    viewerPrevious.setAttribute("aria-disabled", at === 0 ? "true" : "false");
    viewerNext.setAttribute("aria-disabled", at === images.length - 1 ? "true" : "false");
    if (same) {
      return;
    }
    viewing.drawn = "";
    viewing.fits = undefined;
    viewerPicture.hidden = true;
    viewerMessage.hidden = true;
    const current = viewing;
    const shown = function (bitmap) {
      if (viewing !== current || viewing.entry !== entry || viewing.key !== key) {
        return;
      }
      viewerPicture.hidden = !bitmap;
      viewerMessage.hidden = Boolean(bitmap);
      viewerMessage.textContent = bitmap ? "" : label("viewerCannotShow");
      fitViewed();
    };
    if (entry === undefined || !canDrawImages()) {
      shown(undefined);
    } else {
      decode(entry, shown);
    }
  }

  /**
   * Draws the image shown: fitted to the stage and never blown up, or at its real size (one pixel
   * of the image for one of the page), which the stage scrolls. The canvas holds no more pixels
   * than the screen shows or the image has, within its bound.
   */
  function fitViewed() {
    const bitmap = viewing && viewing.entry && viewing.entry.bitmap;
    if (!bitmap) {
      return;
    }
    // The stage's whole size, its scroll bars included: they come only at the real size.
    const fitted = Math.min(
      1,
      (viewerStage.offsetWidth || 1) / bitmap.width,
      (viewerStage.offsetHeight || 1) / bitmap.height,
    );
    viewing.fits = fitted === 1;
    const real = viewing.real && fitted < 1;
    viewerStage.classList.toggle("real", real);
    viewerPicture.classList.toggle("fits", fitted === 1);
    const name = fitted === 1 ? "image" : real ? "viewerFit" : "viewerRealSize";
    viewerPicture.title = fitted === 1 ? "" : label(name);
    viewerPicture.setAttribute("aria-label", label(name));
    const scale = real ? 1 : fitted;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const drawn = width + "x" + height;
    if (viewing.drawn === drawn) {
      return;
    }
    viewing.drawn = drawn;
    let density = Math.min(screenRatio(), 1 / scale);
    density = Math.min(
      density,
      VIEWER_MAX_SIDE / Math.max(width, height),
      Math.sqrt(VIEWER_MAX_PIXELS / (width * height)),
    );
    viewerCanvas.width = Math.max(1, Math.floor(width * density));
    viewerCanvas.height = Math.max(1, Math.floor(height * density));
    viewerCanvas.style.width = width + "px";
    viewerCanvas.style.height = height + "px";
    const context = viewerCanvas.getContext ? viewerCanvas.getContext("2d") : null;
    if (context) {
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, viewerCanvas.width, viewerCanvas.height);
    }
  }

  /** The previous (-1) or the next (1) image of the group; it stops at each end. */
  function walkViewer(step) {
    const images = viewedGroup();
    const at = viewing.at + step;
    if (at >= 0 && at < images.length) {
      showViewed(images, at);
    }
  }

  viewerPrevious.addEventListener("click", function () {
    walkViewer(-1);
  });
  viewerNext.addEventListener("click", function () {
    walkViewer(1);
  });
  viewerClose.addEventListener("click", closeViewer);
  // A click beside the image closes the view (the stage's scroll bars send no click).
  viewerStage.addEventListener("click", function (event) {
    if (event.target === viewerStage) {
      closeViewer();
    }
  });
  // A click on the image shows it at its real size, around the place clicked; another fits it.
  viewerPicture.addEventListener("click", function (event) {
    if (viewing === undefined || viewing.fits !== false) {
      return;
    }
    // Read before the image is drawn again: the page works these out from the layout of the moment.
    const x = event.offsetX || 0;
    const y = event.offsetY || 0;
    const before = viewerCanvas.clientWidth || 1;
    viewing.real = !viewing.real;
    fitViewed();
    // `detail` is 0 for a click made with the keyboard: the image is then read from its start.
    const scale = event.detail ? (viewerCanvas.clientWidth || 1) / before : 0;
    viewerStage.scrollLeft = x * scale - viewerStage.clientWidth / 2;
    viewerStage.scrollTop = y * scale - viewerStage.clientHeight / 2;
  });
  // Before any other listener, wherever the focus is: Escape closes the view and nothing else (it
  // never stops the answer), the left and right arrows walk. Every other key is left alone.
  window.addEventListener(
    "keydown",
    function (event) {
      if (viewing === undefined || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (event.key !== "Escape" && step === 0) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (step === 0) {
        closeViewer();
      } else {
        walkViewer(step);
      }
    },
    true,
  );

  // Lot P2f (D-062): references to files and folders with @.
  const MENU_DELAY_MS = 60;
  const MENU_CONTEXT_CHARS = 300;
  const MENU_QUERY_CHARS = 256;
  let menuTimer = undefined;
  // The last query sent (its id pairs the answer), what the menu shows, and the place it works on.
  let menuId = 0;
  let menuItems = [];
  let menuSelected = 0;
  let menuComplete = true;
  let menuPending = false;
  let menuAt = -1;
  let menuQuery = undefined;
  // Lot P7c: whether the menu lists the commands of `/`, not the files of `@`.
  let menuSlash = false;
  // The word the user closed with Escape: the menu does not open again for it.
  let menuDismissed = undefined;

  /**
   * The @ word the caret is in: where it starts and the text typed after it, or `undefined`. An @
   * starts a word only at the start of the text or after a space, a line break or an opening
   * bracket (so an e-mail address does not); the quoted form `@"` goes on across spaces.
   */
  function mentionContext() {
    const text = input.value;
    const caret = input.selectionStart;
    if (typeof caret !== "number" || caret !== input.selectionEnd) {
      return undefined;
    }
    const floor = Math.max(0, caret - MENU_CONTEXT_CHARS);
    for (let at = caret - 1; at >= floor; at--) {
      const char = text.charAt(at);
      if (char === "\n") {
        return undefined;
      }
      if (char !== "@") {
        continue;
      }
      const before = at === 0 ? "" : text.charAt(at - 1);
      if (before !== "" && !/\s/.test(before) && "([{".indexOf(before) < 0) {
        return undefined;
      }
      const rest = text.slice(at + 1, caret);
      let query;
      if (rest.charAt(0) === '"') {
        if (rest.indexOf('"', 1) >= 0) {
          return undefined;
        }
        query = rest.slice(1);
      } else {
        if (/\s/.test(rest)) {
          return undefined;
        }
        query = rest;
      }
      return query.length > MENU_QUERY_CHARS ? undefined : { at: at, query: query };
    }
    return undefined;
  }

  /**
   * Lot P7c: the command the message starts with `/`, while the caret is in its name. A path
   * (`/usr/bin`) is none.
   */
  function slashContext() {
    const caret = input.selectionStart;
    if (typeof caret !== "number" || caret !== input.selectionEnd) {
      return undefined;
    }
    const match = /^\/([A-Za-z0-9_-]{0,64})(?=\s|$)/.exec(input.value);
    return match === null || caret < 1 || caret > match[0].length
      ? undefined
      : { at: 0, query: match[1], slash: true };
  }

  function mentionMenuOpen() {
    return !mentionMenu.hidden;
  }

  function closeMentionMenu() {
    clearTimeout(menuTimer);
    menuTimer = undefined;
    menuQuery = undefined;
    menuAt = -1;
    menuPending = false;
    menuItems = [];
    // A stale answer still on its way is dropped: its id is no longer the last.
    menuId += 1;
    // A menu that was never open leaves the input as it is.
    if (!mentionMenu.hidden) {
      mentionMenu.hidden = true;
      mentionMenu.replaceChildren();
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }
  }

  function optionId(index) {
    return "mention-option-" + index;
  }

  function drawMentionMenu() {
    const rows = [];
    const header = el("div", "mention-menu-header");
    // Lot P4b: the title names the terminals when the menu lists one (P7g's human test).
    const withTerminals = menuItems.some(function (item) {
      return item.kind === "terminal";
    });
    header.append(
      el(
        "span",
        "mention-menu-title",
        label(menuSlash ? "slashTitle" : withTerminals ? "menuTitleTerminals" : "menuTitle"),
      ),
    );
    rows.push(header);
    menuItems.forEach(function (item, index) {
      const row = el("div", "mention-item" + (index === menuSelected ? " selected" : ""));
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", index === menuSelected ? "true" : "false");
      row.id = optionId(index);
      row.append(el("span", "mention-item-name", item.name + (item.kind === "folder" ? "/" : "")));
      const where = (item.folder ? item.folder + ": " : "") + item.dir;
      if (where !== "") {
        // Lot P7: a command's description is a sentence, read from its start; a path, from its end.
        row.append(
          el(
            "span",
            // Lot P7g: a terminal's last command is read from its start too.
            item.kind === "command" || item.kind === "terminal"
              ? "mention-item-about"
              : "mention-item-dir",
            where,
          ),
        );
      }
      // The input keeps the focus: a click chooses the row without moving it.
      row.addEventListener("mousedown", function (event) {
        event.preventDefault();
        acceptMention(index);
      });
      rows.push(row);
    });
    if (menuItems.length === 0) {
      rows.push(
        el("div", "mention-note", menuPending ? label("menuSearching") : label("menuNone")),
      );
    }
    if (!menuComplete) {
      rows.push(el("div", "mention-note warning", label("menuIncomplete")));
    }
    mentionMenu.replaceChildren.apply(mentionMenu, rows);
    mentionMenu.setAttribute("aria-label", label(menuSlash ? "slashLabel" : "menuLabel"));
    input.setAttribute("aria-expanded", "true");
    if (menuItems.length > 0) {
      input.setAttribute("aria-activedescendant", optionId(menuSelected));
      const chosen = mentionMenu.children[menuSelected + 1];
      if (chosen && typeof chosen.scrollIntoView === "function") {
        chosen.scrollIntoView({ block: "nearest" });
      }
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  /** Opens, narrows or closes the menu for the word at the caret; asks the extension a moment later. */
  function updateMenu() {
    const context = slashContext() || mentionContext();
    if (context === undefined || state === undefined) {
      menuDismissed = undefined;
      closeMentionMenu();
      return;
    }
    const key = context.at + ":" + context.query;
    if (menuDismissed === key) {
      return;
    }
    menuDismissed = undefined;
    if (mentionMenuOpen() && context.at === menuAt && context.query === menuQuery) {
      return;
    }
    menuAt = context.at;
    menuQuery = context.query;
    menuSlash = context.slash === true;
    menuPending = true;
    mentionMenu.hidden = false;
    drawMentionMenu();
    clearTimeout(menuTimer);
    menuTimer = setTimeout(function () {
      menuTimer = undefined;
      menuId += 1;
      post({
        type: context.slash === true ? "slashQuery" : "mentionQuery",
        id: menuId,
        query: context.query,
      });
    }, MENU_DELAY_MS);
  }

  function onMentionResults(message) {
    // An older answer, or an answer for a menu that closed, is dropped.
    if (message.id !== menuId || !mentionMenuOpen() || !Array.isArray(message.items)) {
      return;
    }
    menuItems = message.items;
    menuSelected = 0;
    menuComplete = message.complete !== false;
    menuPending = false;
    // Lot P7c: a word that starts no command is a plain message: the menu leaves Enter alone.
    if (menuSlash && menuItems.length === 0) {
      menuDismissed = menuAt + ":" + menuQuery;
      closeMentionMenu();
      return;
    }
    drawMentionMenu();
  }

  /** Whether the message already holds this file's reference outside the word being typed. */
  function alreadyMentioned(text, token, start, end) {
    const other = text.slice(0, start) + "\n" + text.slice(end);
    let from = 0;
    for (;;) {
      const found = other.indexOf(token, from);
      if (found < 0) {
        return false;
      }
      const before = found === 0 ? "" : other.charAt(found - 1);
      const after = other.charAt(found + token.length);
      if (
        (before === "" || /[\s([{]/.test(before)) &&
        (after === "" || /[\s.,;:)!?]/.test(after))
      ) {
        return true;
      }
      from = found + 1;
    }
  }

  /** Puts the chosen row in the message in place of the typed word (D-062: as the reference does). */
  function acceptMention(index) {
    const item = menuItems[index];
    if (!item || typeof item.insert !== "string" || menuAt < 0) {
      closeMentionMenu();
      return;
    }
    const text = input.value;
    const start = menuAt;
    // Lot P7c: the caret may stand inside a command's name: the whole name is replaced, with its space.
    const named = menuAt + menuQuery.length + 1;
    const end = !menuSlash
      ? input.selectionStart
      : /\s/.test(text.charAt(named))
        ? named + 1
        : named;
    let replacement = item.insert;
    // A file already in the message is not inserted twice.
    if (item.kind === "file" && alreadyMentioned(text, replacement.trim(), start, end)) {
      replacement = "";
    }
    const caret = start + replacement.length;
    input.value = text.slice(0, start) + replacement + text.slice(end);
    input.setSelectionRange(caret, caret);
    fitInput();
    if (state !== undefined) {
      drawSendButton();
    }
    clearTimeout(draftTimer);
    draftTimer = setTimeout(sendDraft, DRAFT_DELAY_MS);
    // A folder goes on in the menu (its entries); a file closes it.
    if (item.kind === "folder" && replacement !== "") {
      menuQuery = undefined;
      updateMenu();
    } else {
      closeMentionMenu();
    }
  }

  /** The keys of the open menu: arrows move, Enter or Tab choose, Escape closes. Enter never sends here. */
  function onMentionKey(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (menuItems.length > 0) {
        const step = event.key === "ArrowDown" ? 1 : menuItems.length - 1;
        menuSelected = (menuSelected + step) % menuItems.length;
        drawMentionMenu();
      }
      return true;
    }
    // Lot P7c: a command's name typed to its end: Enter sends it, as any message.
    if (
      menuSlash &&
      event.key === "Enter" &&
      !event.shiftKey &&
      menuItems.some(function (item) {
        return item.name === "/" + menuQuery;
      })
    ) {
      closeMentionMenu();
      return false;
    }
    if ((event.key === "Enter" && !event.shiftKey) || (event.key === "Tab" && !event.shiftKey)) {
      event.preventDefault();
      if (menuItems.length > 0) {
        acceptMention(menuSelected);
      } else {
        menuDismissed = menuAt + ":" + menuQuery;
        closeMentionMenu();
      }
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      menuDismissed = menuAt + ":" + menuQuery;
      closeMentionMenu();
      return true;
    }
    return false;
  }

  /** The word under a mark: what the model gets for the reference (`whole`, a part, a pointer). */
  function markState(mark) {
    // Lot P2g: the editor's context the message was sent with.
    if (mark.kind === "selection") {
      return label("stateSelection");
    }
    if (mark.kind === "open_file") {
      return label("stateOpenFile");
    }
    // Lot P7g: a terminal's mark says how many lines of its output go.
    if (mark.kind === "terminal" && typeof mark.text === "string") {
      return mark.text;
    }
    if (mark.kind === "image" && mark.state === "whole") {
      return label("stateAttached");
    }
    return mark.state === "whole"
      ? label("stateWhole")
      : mark.state === "excerpt"
        ? label("stateExcerpt")
        : mark.state === "outside"
          ? label("stateOutside")
          : mark.kind === "document"
            ? label("stateDocument")
            : label("statePointer");
  }

  function markNode(mark, tag) {
    const node = el(
      tag,
      "mention-mark " + mark.state + " kind-" + mark.kind + (mark.unsaved ? " unsaved" : ""),
    );
    node.append(
      el("span", "mention-mark-label", String(mark.label)),
      el("span", "mention-mark-state", markState(mark)),
    );
    if (mark.unsaved) {
      node.title = label("stateUnsaved");
    }
    return node;
  }

  /** The line of the draft's references beside the images waiting (their metadata only). */
  function drawMentions() {
    const marks = state && Array.isArray(state.mentions) ? state.mentions : [];
    mentionsView.replaceChildren();
    mentionsView.hidden = marks.length === 0;
    if (marks.length === 0) {
      return;
    }
    mentionsView.setAttribute("aria-label", label("marksLabel"));
    marks.forEach(function (mark) {
      mentionsView.append(markNode(mark, "span"));
    });
    if (
      marks.some(function (mark) {
        return mark.unsaved;
      })
    ) {
      mentionsView.append(el("span", "mention-note", label("stateUnsaved")));
    }
  }

  /**
   * Lot P2g: the pill of the editor's context (the file's name, and the lines of a selection) with
   * its X, which leaves it out of the next message. The extension never sends a path or a text.
   */
  function drawContext() {
    const context = state ? state.editorContext : undefined;
    contextView.replaceChildren();
    contextView.hidden = !context;
    if (!context) {
      return;
    }
    let text = String(context.name);
    if (context.kind === "selection" && typeof context.from === "number") {
      text += "#" + context.from + (context.to !== context.from ? "-" + context.to : "");
    }
    const pill = el(
      "span",
      "context-pill " + context.kind + (context.pathOnly ? " path-only" : ""),
    );
    pill.title = label("contextLabel");
    pill.setAttribute("aria-label", label("contextLabel") + ": " + text);
    pill.append(el("span", "context-name", text));
    if (context.pathOnly) {
      const note = el("span", "context-note", label("contextPathOnly"));
      note.title = label("contextPathOnlyTitle");
      pill.append(note);
    }
    const remove = el("button", "icon-button context-remove");
    setIcon(remove, "reject", "contextRemove");
    remove.addEventListener("click", function () {
      post({ type: "detachContext", what: context.kind });
    });
    pill.append(remove);
    contextView.append(pill);
  }

  /**
   * Lot P2g: references put in the composer from the editor (Alt+K, Add to Chat, a drop): each at
   * the caret, followed by a space, never twice; a space before one that would touch a word.
   */
  function insertTexts(texts) {
    const text = input.value;
    const start = typeof input.selectionStart === "number" ? input.selectionStart : text.length;
    const end = typeof input.selectionEnd === "number" ? input.selectionEnd : start;
    let head = text.slice(0, start);
    const tail = text.slice(end);
    let inserted = 0;
    for (const token of Array.isArray(texts) ? texts : []) {
      if (typeof token !== "string" || token === "") {
        continue;
      }
      if (alreadyMentioned(head + tail, token, head.length, head.length)) {
        continue;
      }
      if (head !== "" && !/[\s([{]$/.test(head)) {
        head += " ";
      }
      head += token + " ";
      inserted += 1;
    }
    input.focus();
    if (inserted === 0) {
      return;
    }
    input.value = head + tail;
    input.setSelectionRange(head.length, head.length);
    fitInput();
    if (state !== undefined) {
      drawSendButton();
    }
    // The extension marks the references of the draft (lesson 61: every way in goes there).
    sendDraft();
  }

  /** The marks under a sent message; a click opens the file (the extension knows the path). */
  function userMentionsNode(turn, turnIndex) {
    const row = el("div", "user-mentions");
    turn.mentions.forEach(function (mark, markIndex) {
      const openable = mark.kind !== "outside" && mark.state !== "outside";
      const node = markNode(mark, openable ? "button" : "span");
      if (openable) {
        node.title = mark.unsaved ? label("stateUnsaved") : label("openMark");
        node.addEventListener("click", function () {
          post({ type: "openMention", turn: turnIndex, mention: markIndex });
        });
      }
      row.append(node);
    });
    return row;
  }

  /** Base64 text of the bytes of a pasted file. */
  function toBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const CHUNK = 0x8000;
    let binary = "";
    for (let at = 0; at < bytes.length; at += CHUNK) {
      binary += String.fromCharCode.apply(null, bytes.subarray(at, at + CHUNK));
    }
    return btoa(binary);
  }

  /**
   * Lot P4d: the invisible characters taken out of a pasted text, as the reference does (the same
   * list as `src/composer.ts`, which takes them out again of anything sent): zero width space and
   * non-joiner, the word joiner and its kin, the byte order mark, the soft hyphen, the marks of the
   * writing direction, and the Unicode tags. The zero width joiner of emoji stays.
   */
  const INVISIBLE_CODES = [
    0x00ad, 0x061c, 0x200b, 0x200c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2060,
    0x2061, 0x2062, 0x2063, 0x2064, 0x2066, 0x2067, 0x2068, 0x2069, 0xfeff,
  ];
  const INVISIBLE = new RegExp(
    "[" +
      INVISIBLE_CODES.map(function (code) {
        return String.fromCharCode(code);
      }).join("") +
      String.fromCodePoint(0xe0000) +
      "-" +
      String.fromCodePoint(0xe007f) +
      "]",
    "gu",
  );

  function showPasteNote(text) {
    pasteNote.textContent = text;
    pasteNote.hidden = text === "";
  }

  /** A pasted text with invisible characters: put in without them, under a note that says so. */
  function pasteText(event) {
    const data = event.clipboardData;
    const text = data && typeof data.getData === "function" ? data.getData("text/plain") : "";
    if (typeof text !== "string" || text === "") {
      return false;
    }
    let removed = 0;
    const cleaned = text.replace(INVISIBLE, function () {
      removed += 1;
      return "";
    });
    if (removed === 0) {
      return false;
    }
    event.preventDefault();
    const value = input.value;
    const start = typeof input.selectionStart === "number" ? input.selectionStart : value.length;
    const end = typeof input.selectionEnd === "number" ? input.selectionEnd : start;
    input.value = value.slice(0, start) + cleaned + value.slice(end);
    const caret = start + cleaned.length;
    input.setSelectionRange(caret, caret);
    fitInput();
    if (state !== undefined) {
      drawSendButton();
    }
    sendDraft();
    showPasteNote(label("invisibleRemoved").replace("{count}", String(removed)));
    return true;
  }

  /** A paste that holds image files: each is checked, read and posted; nothing else is pasted. */
  function onPaste(event) {
    const items = event.clipboardData && event.clipboardData.items ? event.clipboardData.items : [];
    const files = [];
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      if (
        item &&
        item.kind === "file" &&
        typeof item.type === "string" &&
        item.type.indexOf("image/") === 0
      ) {
        const file = item.getAsFile();
        if (file) {
          files.push(file);
        }
      }
    }
    if (files.length === 0) {
      // Lot P4d: a text paste, without its invisible characters.
      pasteText(event);
      return;
    }
    event.preventDefault();
    attachFiles(files);
  }

  /** Files of the system (a paste, a drop): each image is checked, read and posted. */
  function attachFiles(files) {
    if (state === undefined || !state.vision) {
      showLocalError(label("attachNeedsVision"));
      return;
    }
    for (const file of files) {
      if (IMAGE_TYPES.indexOf(file.type) < 0) {
        showLocalError(label("imageType"));
        continue;
      }
      if (maxImageBytes > 0 && file.size > maxImageBytes) {
        showLocalError(label("imageTooLarge"));
        continue;
      }
      file.arrayBuffer().then(
        function (buffer) {
          post({ type: "attachImage", mediaType: file.type, data: toBase64(buffer) });
        },
        function () {
          showLocalError(label("imageUnreadable"));
        },
      );
    }
  }

  // Lot P2g: files dropped on the panel, as the reference reads them. The editor's own formats
  // first (an address per line, then its JSON lists of resources and of editors), then the plain
  // address list, and the system's files. The webview reads no name: it passes the addresses on.
  const URI_LIST = "application/vnd.code.uri-list";
  const DROP_TYPES = [URI_LIST, "resourceurls", "codeeditors", "text/uri-list", "Files"];
  const MAX_DROPPED = 100;
  const MAX_DROPPED_URI_CHARS = 4096;
  const DRAG_HINT_MS = 500;
  let dragStarted = 0;
  let dragShift = false;
  // The system's files of the last drop, attached if the extension says no reference stood for them.
  let droppedFiles = [];

  function listOf(value) {
    return value && typeof value.length === "number" ? Array.prototype.slice.call(value) : [];
  }

  function carriesFiles(event) {
    const types = listOf(event && event.dataTransfer ? event.dataTransfer.types : undefined);
    return DROP_TYPES.some(function (type) {
      return types.indexOf(type) >= 0;
    });
  }

  function readData(transfer, type) {
    try {
      const value = transfer.getData(type);
      return typeof value === "string" ? value : "";
    } catch {
      return "";
    }
  }

  /** The address of one item of the editor's JSON lists: a text, or an object with its resource. */
  function itemAddress(item) {
    if (typeof item === "string") {
      return item;
    }
    const resource = item && typeof item === "object" ? item.resource : undefined;
    if (typeof resource === "string") {
      return resource;
    }
    if (resource && typeof resource === "object") {
      if (typeof resource.external === "string") {
        return resource.external;
      }
      if (resource.scheme === "vscode-remote" && typeof resource.path === "string") {
        return "vscode-remote://" + String(resource.authority || "") + resource.path;
      }
    }
    return "";
  }

  function dropAddresses(transfer) {
    let found = [];
    const codeList = readData(transfer, URI_LIST);
    if (codeList !== "") {
      found = codeList.split(/\r?\n/);
    } else {
      for (const type of ["resourceurls", "codeeditors"]) {
        const raw = readData(transfer, type);
        if (raw === "") {
          continue;
        }
        try {
          listOf(JSON.parse(raw)).forEach(function (item) {
            found.push(itemAddress(item));
          });
        } catch {
          // A list that is not JSON gives nothing.
        }
      }
      if (found.length === 0) {
        found = readData(transfer, "text/uri-list")
          .split(/\r?\n/)
          .filter(function (line) {
            return line.charAt(0) !== "#";
          });
      }
    }
    const out = [];
    for (const raw of found) {
      const address = String(raw).trim();
      if (
        address !== "" &&
        address.length <= MAX_DROPPED_URI_CHARS &&
        address.indexOf("\0") < 0 &&
        out.indexOf(address) < 0 &&
        out.length < MAX_DROPPED
      ) {
        out.push(address);
      }
    }
    return out;
  }

  function stop(event) {
    if (typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    if (typeof event.stopPropagation === "function") {
      event.stopPropagation();
    }
  }

  app.addEventListener("dragenter", function (event) {
    if (!carriesFiles(event)) {
      return;
    }
    stop(event);
    if (dropOverlay.hidden) {
      dragStarted = Date.now();
      dragShift = event.shiftKey === true;
    }
    dropOverlay.textContent = label("dropOverlay");
    dropOverlay.hidden = false;
  });
  app.addEventListener("dragover", function (event) {
    if (!carriesFiles(event)) {
      return;
    }
    stop(event);
    if (event.shiftKey === true) {
      dragShift = true;
    }
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
    dropOverlay.textContent = label("dropOverlay");
    dropOverlay.hidden = false;
  });
  app.addEventListener("dragleave", function (event) {
    // Only a drag that leaves the panel itself (no element of it under the pointer) counts.
    if (event.relatedTarget !== null && event.relatedTarget !== undefined) {
      return;
    }
    const quick = !dropOverlay.hidden && !dragShift && Date.now() - dragStarted < DRAG_HINT_MS;
    dropOverlay.hidden = true;
    if (quick) {
      post({ type: "dropHint" });
    }
  });
  app.addEventListener("drop", function (event) {
    if (!carriesFiles(event)) {
      return;
    }
    stop(event);
    dropOverlay.hidden = true;
    input.focus();
    const transfer = event.dataTransfer;
    const addresses = dropAddresses(transfer);
    droppedFiles = listOf(transfer.files);
    if (addresses.length === 0) {
      // Found in the human test: a drop from the system's file manager carries its files but no
      // address the panel can read; only a picture can go (as the paper clip), never a file
      // taken for one.
      const pictures = droppedFiles.filter(function (file) {
        return IMAGE_TYPES.indexOf(file.type) >= 0;
      });
      if (pictures.length < droppedFiles.length) {
        showLocalError(label("dropNotReference"));
      }
      if (pictures.length > 0) {
        attachFiles(pictures);
      }
      droppedFiles = [];
      return;
    }
    post({ type: "dropFiles", uris: addresses, files: droppedFiles.length > 0 });
  });

  /**
   * Lot P6a: the extension asks for the composer, then reveals the view: the editor takes the focus
   * from the input and gives it back, some 50 ms later, to the page alone. For a moment the page
   * hands it to the composer again.
   */
  const COMPOSER_FOCUS_MS = 1000;
  let composerWanted = 0;
  // Go to the Last Answer has the same moment to cross (the morning's human test of P8j): the
  // heading it focused, given the focus again when the page gets it back.
  let headingWanted = 0;
  let wantedHeading = null;

  function focusComposer() {
    composerWanted = Date.now() + COMPOSER_FOCUS_MS;
    headingWanted = 0;
    wantedHeading = null;
    input.focus();
  }

  // Lot P6b: the editor does not know that a view like this one has the keyboard; the page says it,
  // and the panel's key (the dictation's) works only then.
  window.addEventListener("focus", function () {
    post({ type: "panelFocus" });
    if (Date.now() < composerWanted) {
      input.focus();
    } else if (Date.now() < headingWanted && wantedHeading !== null) {
      wantedHeading.focus({ preventScroll: true });
    }
  });
  window.addEventListener("blur", function () {
    post({ type: "panelBlur" });
  });

  /** Lot P2g: the extension's references for the composer, and the files a drop left to attach. */
  function onInsert(message) {
    // Lot P4i: what is inserted goes to the composer, which an enlarged image would keep closed.
    closeViewer();
    insertTexts(message.texts);
    focusComposer();
    if (message.attachFiles === true && droppedFiles.length > 0) {
      attachFiles(droppedFiles);
    }
    droppedFiles = [];
  }

  // Lot P6b (D-081): the dictation. The desktop application holds the microphone: the page only
  // asks, and draws what the extension says.
  let dictation = { phase: "off" };

  function dictating() {
    return dictation.phase !== "off";
  }

  function drawDictation() {
    const phase = dictation.phase;
    setIcon(micButton, "mic", dictating() ? "dictateFinish" : "dictate");
    micButton.classList.toggle("listening", phase === "listening");
    micButton.classList.toggle("waiting", phase === "starting" || phase === "writing");
    micButton.setAttribute("aria-pressed", dictating() ? "true" : "false");
    dictationView.replaceChildren();
    const note = typeof dictation.note === "string" ? dictation.note : "";
    dictationView.hidden = !dictating() && note === "";
    dictationView.classList.toggle("note", !dictating());
    if (dictationView.hidden) {
      return;
    }
    if (!dictating()) {
      dictationView.append(el("span", "dictation-text", note));
      return;
    }
    if (phase !== "listening") {
      const key = phase === "starting" ? "dictationStarting" : "dictationWriting";
      dictationView.append(el("span", "dictation-text", label(key)));
      return;
    }
    const meter = el("span", "dictation-meter");
    meter.setAttribute("aria-hidden", "true");
    const level = el("span", "dictation-level");
    level.style.width = Math.max(0, Math.min(100, Number(dictation.level) || 0)) + "%";
    meter.append(level);
    const parts = [label("dictationListening")];
    parts.push((Number(dictation.seconds) || 0) + " " + label("seconds"));
    if (typeof dictation.left === "number") {
      parts.push(label("dictationLeft").replace("{seconds}", String(dictation.left)));
    }
    dictationView.append(
      meter,
      el("span", "dictation-text", parts.join(", ") + "."),
      el("span", "dictation-hint", label("dictationHint")),
    );
  }

  function onDictation(next) {
    const before = dictation.phase;
    dictation = next && typeof next.phase === "string" ? next : { phase: "off" };
    drawDictation();
    // Screen readers hear each step once, never the seconds.
    const words = {
      starting: label("dictationStarting"),
      listening: label("dictationListening"),
      writing: label("dictationWriting"),
      off: typeof dictation.note === "string" ? dictation.note : "",
    };
    if (before !== dictation.phase && words[dictation.phase]) {
      statusView.textContent = words[dictation.phase];
      announced = "";
    }
  }

  /**
   * The text heard, at the caret, beside what is written and never in its place: a selection is
   * kept, the text goes after it. Set apart by spaces where it would touch a word. Never sent.
   */
  function onDictated(text) {
    if (typeof text !== "string" || text === "") {
      return;
    }
    closeViewer();
    closeMentionMenu();
    const value = input.value;
    const at = typeof input.selectionEnd === "number" ? input.selectionEnd : value.length;
    const head = value.slice(0, at);
    const tail = value.slice(at);
    const before = head === "" || /[\s([{"']$/.test(head) ? "" : " ";
    const after = tail === "" || /^[\s.,;:!?)\]}"']/.test(tail) ? "" : " ";
    input.value = head + before + text + after + tail;
    const caret = (head + before + text).length;
    input.setSelectionRange(caret, caret);
    input.focus();
    fitInput();
    showLocalError("");
    if (state !== undefined) {
      drawSendButton();
    }
    sendDraft();
    statusView.textContent = label("dictationAdded");
    announced = "";
  }

  // The box keeps the focus and its caret: Escape works at once, and the text knows its place.
  micButton.addEventListener("mousedown", function (event) {
    event.preventDefault();
  });
  micButton.addEventListener("click", function () {
    input.focus();
    if (!dictating()) {
      post({ type: "dictateStart" });
    } else if (dictation.phase === "listening") {
      post({ type: "dictateStop" });
    } else if (dictation.phase === "starting") {
      post({ type: "dictateCancel" });
    }
  });
  // Before any other listener, as the enlarged image's: while a dictation runs, Escape drops it and
  // does nothing else (the answer goes on). On macOS the key Option+D would also write a letter.
  window.addEventListener(
    "keydown",
    function (event) {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyD") {
        event.preventDefault();
        return;
      }
      if (event.key !== "Escape" || event.isComposing || !dictating() || viewing !== undefined) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      post({ type: "dictateCancel" });
    },
    true,
  );

  // Lot P8n (D-113): the speaker. The desktop application speaks: the page only asks, and draws
  // what the extension says (its title says the state and what a click does).
  let readAloud = { state: "absent", title: "" };

  function onReadAloud(next) {
    readAloud =
      next && typeof next.state === "string" && typeof next.title === "string"
        ? next
        : { state: "absent", title: "" };
    const kind = readAloud.state;
    speakerButton.hidden = kind === "absent";
    const name = kind === "off" ? "speakerOff" : "speaker";
    if (speakerButton.iconName !== name) {
      speakerButton.replaceChildren(icon(name));
      speakerButton.iconName = name;
    }
    speakerButton.title = readAloud.title;
    speakerButton.setAttribute("aria-label", readAloud.title);
    speakerButton.setAttribute(
      "aria-pressed",
      kind === "on" || kind === "speaking" ? "true" : "false",
    );
    speakerButton.classList.toggle("speaking", kind === "speaking");
    speakerButton.classList.toggle("unavailable", kind === "unavailable");
  }

  speakerButton.addEventListener("mousedown", function (event) {
    event.preventDefault();
  });
  speakerButton.addEventListener("click", function () {
    post({ type: "readAloudToggle" });
  });
  // Escape stops the reading only when nothing else takes it (a menu, an enlarged image, a
  // dictation, the answer that Escape stops, a card or a field of its own). The window hears every
  // key first, as the page's other keys: the decision waits until the key went through the page.
  window.addEventListener(
    "keydown",
    function (event) {
      if (
        event.key !== "Escape" ||
        event.isComposing ||
        readAloud.state !== "speaking" ||
        dictating() ||
        viewing !== undefined ||
        !modeMenu.hidden ||
        !roleMenu.hidden ||
        !mentionMenu.hidden ||
        (busy() && state.escapeStops !== false)
      ) {
        return;
      }
      setTimeout(function () {
        if (!event.defaultPrevented && readAloud.state === "speaking") {
          post({ type: "readAloudStop" });
        }
      }, 0);
    },
    true,
  );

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

  /** Lot P8i: the classes of the pieces of a coloured block, by `highlight.TOKEN_KINDS`. */
  const TOKEN_CLASSES = [
    undefined,
    "tok-comment",
    "tok-string",
    "tok-number",
    "tok-keyword",
    "tok-name",
  ];

  /**
   * Lot P8i: the code of a block, in coloured pieces when the extension sent them and they cover
   * the text exactly; plain otherwise. Each piece is text, never markup.
   */
  function codeNode(block) {
    const node = el("code");
    const text = String(block.text);
    const spans = block.spans;
    let covered = 0;
    let usable = Array.isArray(spans) && spans.length % 2 === 0;
    if (usable) {
      for (let index = 0; index < spans.length; index += 2) {
        const kind = spans[index];
        const length = spans[index + 1];
        if (!Number.isInteger(kind) || kind < 0 || kind >= TOKEN_CLASSES.length) {
          usable = false;
          break;
        }
        if (!Number.isInteger(length) || length <= 0) {
          usable = false;
          break;
        }
        covered += length;
      }
    }
    if (!usable || covered !== text.length) {
      node.textContent = text;
      return node;
    }
    let at = 0;
    for (let index = 0; index < spans.length; index += 2) {
      const piece = text.slice(at, at + spans[index + 1]);
      at += spans[index + 1];
      const kind = TOKEN_CLASSES[spans[index]];
      node.append(kind === undefined ? document.createTextNode(piece) : el("span", kind, piece));
    }
    return node;
  }

  /** Lot P8i: a word button of a code block's bar, naming the block as the copy icon does. */
  function codeAction(className, labelKey, titleKey, type, place) {
    const button = el("button", "code-action " + className, label(labelKey));
    button.title = label(titleKey);
    const turn = place.turn;
    const code = place.code;
    button.addEventListener("click", function () {
      post({ type: type, turn: turn, block: code });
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
        // Lot P8i: the block's text goes to the editor; the extension takes it from its own copy.
        bar.append(codeAction("insert-code", "insertCode", "insertCodeTitle", "insertCode", place));
        bar.append(
          codeAction("new-code-file", "newCodeFile", "newCodeFileTitle", "newCodeFile", place),
        );
        if (state.diagrams === true && String(block.language).toLowerCase() === "mermaid") {
          bar.append(
            codeAction("open-diagram", "openDiagram", "openDiagramTitle", "openDiagram", place),
          );
        }
        bar.append(copyButton(place.turn, place.code));
        place.code += 1;
      }
      wrapper.append(bar);
      const pre = el("pre");
      pre.append(codeNode(block));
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
    // Lot P2r: the loop ended by itself, going round in circles.
    circles: "circles",
  };

  const TOOL_ICON_NAMES = ["read", "list", "search", "edit", "image", "tool"];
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

  // --- Lot P5b (D-073): the card of a command -----------------------------------------------------

  // The card that waits or runs: its number, its output and its clock, updated in place while it
  // runs, so a click or a selection in the card is never lost to a redraw.
  let liveCommand = undefined;

  /**
   * A button of the card, with its text. It is never given the focus by the page, so an Enter meant
   * for something else cannot press it; the second click of a double click names nothing either,
   * since another card may have taken the place of the first.
   */
  function commandButton(className, key, type, ask) {
    const button = el("button", "command-button " + className, label(key));
    button.addEventListener("click", function (event) {
      if (event && event.detail > 1) {
        return;
      }
      post({ type: type, ask: ask });
    });
    return button;
  }

  function outputNode(text) {
    return el("pre", "command-output", text === "" ? label("commandNoOutput") : text);
  }

  /** How long the command has run, in its card. */
  function drawCommandTime() {
    if (liveCommand !== undefined && liveCommand.clock !== undefined) {
      const ms = Math.max(0, Date.now() - liveCommand.since);
      liveCommand.clock.textContent = stepTime(ms);
    }
  }

  /** The newest lines of the running command's output in view, once its card is in the page. */
  function showNewestOutput() {
    if (liveCommand !== undefined && liveCommand.output !== undefined) {
      liveCommand.output.scrollTop = liveCommand.output.scrollHeight;
    }
  }

  /** New output of the running command: its card alone changes. */
  function onCommandOutput(message) {
    if (
      liveCommand === undefined ||
      liveCommand.ask !== message.ask ||
      typeof message.output !== "string"
    ) {
      return;
    }
    const follow = nearBottom();
    // The state keeps it too: a redraw of the same state shows the newest output.
    liveCommand.command.output = message.output;
    if (liveCommand.output !== undefined) {
      liveCommand.output.textContent =
        message.output === "" ? label("commandNoOutput") : message.output;
    }
    showNewestOutput();
    if (follow) {
      scrollToEnd();
    }
  }

  /** What an open card says and offers, by its state. */
  function appendOpenCommand(node, command) {
    const ask = command.ask;
    const live = { ask: ask, command: command, since: command.since };
    liveCommand = live;
    if (typeof command.folder === "string" && command.folder !== "") {
      const folder = el("div", "command-line command-folder");
      folder.append(
        el("span", "command-name", label("commandFolder")),
        el("span", "command-path", command.folder),
      );
      node.append(folder);
    }
    if (Array.isArray(command.odd) && command.odd.length > 0) {
      const odd = el("div", "command-line command-odd");
      odd.append(
        el("span", "command-name", label("commandOdd")),
        el("span", "command-path", command.odd.join(" ")),
      );
      node.append(odd);
    }
    if (command.state === "asking") {
      if (Array.isArray(command.reasons) && command.reasons.length > 0) {
        const why = el("div", "command-why");
        // Lot P8e: a repository's card says what the copy does, which is no reason to ask.
        why.append(
          el("div", "command-name", label(command.about === true ? "commandAbout" : "commandWhy")),
        );
        const list = el("ul", "command-reasons");
        for (const reason of command.reasons) {
          list.append(el("li", undefined, reason));
        }
        why.append(list);
        node.append(why);
      }
      const actions = el("div", "command-actions");
      actions.append(
        // Lot P7d: a web page's card asks for its site. Lot P7k: a search's card, for its words.
        commandButton(
          "run",
          command.site === true
            ? "commandAllowSite"
            : command.search === true
              ? "commandSearch"
              : "commandRun",
          "commandRun",
          ask,
        ),
        commandButton(
          "reject",
          command.site === true
            ? "commandRefuseSite"
            : command.search === true
              ? "commandRefuseSearch"
              : "commandReject",
          "commandReject",
          ask,
        ),
      );
      if (command.list === "offered") {
        actions.append(commandButton("list", "commandList", "commandList", ask));
      }
      // Lot P7j: another program's tool may be allowed for the conversation.
      if (command.program === true) {
        actions.append(commandButton("list", "commandAllowTool", "commandList", ask));
      }
      node.append(actions);
      if (command.list === "offered") {
        node.append(el("div", "command-list-line", label("commandListLine")));
      } else if (command.list === "listed") {
        node.append(el("div", "command-list-line", label("commandListed")));
      }
      // Lot P7g: the model asked for the background: said before the click.
      if (command.background === "asked") {
        node.append(el("div", "command-list-line", label("commandAsksBackground")));
      }
      return;
    }
    if (command.state === "turn") {
      node.append(el("div", "command-state", label("commandTurn")));
      return;
    }
    live.output = outputNode(typeof command.output === "string" ? command.output : "");
    node.append(live.output);
    if (command.state === "long") {
      node.append(el("div", "command-state long", label("commandLong")));
    }
    const actions = el("div", "command-actions");
    if (command.state === "stopping") {
      actions.append(el("span", "command-state", label("commandStopping")));
    } else {
      if (command.state === "long") {
        actions.append(commandButton("wait", "commandWaitMore", "commandWait", ask));
      }
      actions.append(commandButton("stop", "commandStop", "commandStop", ask));
      // Lot P7g: after a few seconds, the terminal can leave the turn and the answer go on.
      if (command.background === "offered") {
        actions.append(commandButton("background", "commandBackground", "commandBackground", ask));
      }
    }
    if (typeof command.since === "number") {
      live.clock = el("span", "command-clock");
      actions.append(live.clock);
    }
    node.append(actions);
    drawCommandTime();
  }

  /**
   * The card of a command: the very text that is judged and given to the terminal, whole, as text.
   * Only a command that ended with the code 0 wears the colour of a success (`passed`).
   */
  function commandNode(call, status, place) {
    const command = call.command;
    const ended = command.state === "ended";
    const node = el(
      "div",
      "tool-call command-call " +
        status +
        (ended && typeof command.end === "string" ? " end-" + command.end : ""),
    );
    const mark = el("span", "tool-icon");
    mark.append(icon("tool"));
    node.append(mark, el("span", "tool-label", call.label));
    if (call.note) {
      node.append(el("span", "tool-note", call.note));
    }
    node.append(el("pre", "command-text", command.text));
    if (!ended) {
      appendOpenCommand(node, command);
      return node;
    }
    if (typeof command.output === "string" && command.output !== "") {
      const key = place ? place.turn + ":c" + place.round + "." + place.call : "command";
      const fold = foldNode("command-fold", key, label("commandOutput"), false);
      fold.append(
        outputNode(command.output),
        el("div", "command-list-line", label("commandSeeTerminal")),
      );
      node.append(fold);
    }
    return node;
  }

  /**
   * Lot P6c: the card of a calculation: what was asked, then the figure (or the table of figures),
   * then where it comes from. A warning or a cut is said before the figures are read.
   */
  function calculationNode(call, status) {
    const table = call.table;
    const node = el("div", "tool-call table-call " + status);
    const mark = el("span", "tool-icon");
    mark.append(icon("tool"));
    node.append(mark, el("span", "tool-label", call.label), el("span", "tool-target", call.target));
    if (call.note) {
      node.append(el("span", "tool-note", call.note));
    }
    node.append(el("div", "table-asked", label("tableAsked") + " " + table.question));
    if (typeof table.warning === "string") {
      node.append(el("div", "table-warning", table.warning));
    }
    if (!Array.isArray(table.columns) || !Array.isArray(table.rows)) {
      return node;
    }
    if (table.rows.length === 1) {
      const figures = el("dl", "table-figures");
      table.columns.forEach(function (column, index) {
        figures.append(el("dt", "", column), el("dd", "", String(table.rows[0][index])));
      });
      node.append(figures);
    } else {
      const grid = el("table", "");
      const head = el("tr", "");
      for (const column of table.columns) {
        const cell = el("th", "", column);
        cell.scope = "col";
        head.append(cell);
      }
      const top = el("thead", "");
      top.append(head);
      const body = el("tbody", "");
      for (const row of table.rows) {
        const line = el("tr", "");
        for (const value of row) {
          const number = /^-?\d+(\.\d+)?$/.test(value);
          line.append(el("td", number ? "number" : "", value));
        }
        body.append(line);
      }
      grid.append(top, body);
      const holder = el("div", "table-rows");
      // Reachable by the keyboard, since a long table scrolls inside the card.
      holder.tabIndex = 0;
      holder.append(grid);
      node.append(holder);
    }
    if (typeof table.total === "string") {
      node.append(el("div", "table-total", label("tableTotal") + ": " + table.total));
    }
    if (typeof table.cut === "string") {
      node.append(el("div", "table-cut", table.cut));
    }
    if (Array.isArray(table.source)) {
      const dot = " " + String.fromCharCode(0xb7) + " ";
      node.append(el("div", "table-source", table.source.join(dot)));
    }
    return node;
  }

  // --- Lot P8f (D-100): a question of the model, with its choices -------------------------------

  // The card that waits: its number, the button or field that had the focus, and the words typed
  // in its field, kept through a redraw; and the last card the focus was given to.
  let questionAsk = undefined;
  const questionButtons = new Map();
  let questionField = undefined;
  const questionDrafts = new Map();
  let questionFocused = 0;

  function answerQuestion(ask, answer) {
    const message = { type: "questionAnswer", ask: ask };
    for (const key of Object.keys(answer)) {
      message[key] = answer[key];
    }
    questionDrafts.delete(ask);
    post(message);
  }

  /**
   * The card of a question: the question, a button for each choice (1 to 4 on the keyboard), a
   * field for an answer in the user's own words, and Skip. Escape is never an answer. Once
   * answered, the card shows what was chosen.
   */
  function questionNode(call, status) {
    const question = call.question;
    const asking = typeof question.ask === "number";
    const node = el("div", "tool-call question-call " + status);
    const mark = el("span", "tool-icon");
    mark.append(icon("tool"));
    node.append(mark, el("span", "tool-label", call.label));
    if (call.note && !asking) {
      node.append(el("span", "tool-note", call.note));
    }
    node.append(el("div", "question-text", question.question));
    const choices = el("div", "question-choices");
    question.choices.forEach(function (choice, index) {
      const chosen = question.chosen === index;
      const button = el("button", "question-choice" + (chosen ? " chosen" : ""));
      button.append(el("span", "question-number", String(index + 1)));
      const words = el("span", "question-words");
      words.append(el("span", "question-label", choice.label));
      if (typeof choice.detail === "string") {
        words.append(el("span", "question-detail", choice.detail));
      }
      button.append(words);
      if (asking) {
        button.addEventListener("click", function (event) {
          if (event && event.detail > 1) {
            return;
          }
          answerQuestion(question.ask, { choice: index });
        });
        questionButtons.set(question.ask + ":" + index, button);
      } else {
        button.disabled = true;
        button.setAttribute("aria-pressed", chosen ? "true" : "false");
        if (chosen) {
          button.title = label("questionChosen");
        }
      }
      choices.append(button);
    });
    node.append(choices);
    if (!asking) {
      if (typeof question.text === "string") {
        const own = el("div", "question-answer");
        own.append(
          el("span", "question-answer-lead", label("questionYouAnswered")),
          el("span", "question-answer-text", question.text),
        );
        node.append(own);
      } else if (question.skipped === true) {
        node.append(el("div", "question-answer", label("questionSkipped")));
      }
      return node;
    }
    questionAsk = question.ask;
    const own = el("div", "question-own");
    const field = el("input", "question-field");
    field.type = "text";
    field.placeholder = label("questionOwn");
    field.setAttribute("aria-label", label("questionOwn"));
    field.value = questionDrafts.get(question.ask) || "";
    field.addEventListener("input", function () {
      questionDrafts.set(question.ask, field.value);
    });
    const send = el("button", "question-send", label("questionSend"));
    const sendOwn = function () {
      if (field.value.trim() !== "") {
        answerQuestion(question.ask, { text: field.value });
      }
    };
    send.addEventListener("click", sendOwn);
    field.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        sendOwn();
      }
    });
    questionField = field;
    questionButtons.set(question.ask + ":send", send);
    const skip = el("button", "question-skip", label("questionSkip"));
    skip.title = label("questionSkipTitle");
    skip.addEventListener("click", function (event) {
      if (event && event.detail > 1) {
        return;
      }
      answerQuestion(question.ask, { skip: true });
    });
    questionButtons.set(question.ask + ":skip", skip);
    own.append(field, send, skip);
    node.append(own, el("div", "question-keys", label("questionKeys")));
    // The keyboard on the card: a figure chooses (not in the field, where it is text); Escape
    // answers nothing and stops nothing.
    node.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.target === field || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      const figure = /^[1-4]$/.test(event.key) ? Number(event.key) - 1 : -1;
      if (figure >= 0 && figure < question.choices.length) {
        event.preventDefault();
        answerQuestion(question.ask, { choice: figure });
      }
    });
    return node;
  }

  // --- Lot P5c (D-075): an edit change by change, and the files the conversation changed ----------

  // The list of the edit that waits, kept through a redraw: its place and the button in use.
  let changesList = undefined;
  const changeButtons = new Map();

  /** Lines put in and taken out, as figures. */
  function countsNode(added, removed) {
    const counts = el("span", "line-counts");
    counts.append(el("span", "added", "+" + added), el("span", "removed", "-" + removed));
    return counts;
  }

  /** A button of one change: its icon, and whether it is the choice made. */
  function changeButton(name, key, type, review, change, chosen) {
    const button = el("button", "icon-button change-choice " + name + (chosen ? " chosen" : ""));
    setIcon(button, name, key);
    button.setAttribute("aria-pressed", chosen ? "true" : "false");
    button.addEventListener("click", function () {
      post({ type: type, ask: review.ask, change: change.id });
    });
    changeButtons.set(type + ":" + review.ask + ":" + change.id, button);
    return button;
  }

  /** The changes of an edit that waits: where each is, what was chosen, Accept and Reject. */
  function reviewNode(review) {
    const node = el("div", "changes");
    node.append(el("div", "changes-title", review.title));
    const list = el("div", "changes-list");
    for (const change of review.changes) {
      const row = el("div", "change " + change.state);
      const place = el("button", "change-place", change.place);
      place.title = label("changeShow");
      place.addEventListener("click", function () {
        post({ type: "changeShow", ask: review.ask, change: change.id });
      });
      changeButtons.set("changeShow:" + review.ask + ":" + change.id, place);
      row.append(place, countsNode(change.added, change.removed));
      const said = [
        change.state === "kept" ? label("changeAccepted") : "",
        change.state === "refused" ? label("changeRejected") : "",
        change.own === true ? label("changeOwn") : "",
      ].filter(function (word) {
        return word !== "";
      });
      if (said.length > 0) {
        row.append(el("span", "change-state", said.join(", ")));
      }
      const choices = el("span", "change-choices");
      const refused = change.state === "refused";
      const kept = change.state === "kept";
      choices.append(
        changeButton("reject", "changeReject", "changeReject", review, change, refused),
        changeButton("accept", "changeAccept", "changeAccept", review, change, kept),
      );
      row.append(choices);
      list.append(row);
    }
    node.append(list);
    changesList = list;
    return node;
  }

  /** The files the conversation changed, above the composer: one folded line. */
  function drawFiles() {
    const files = Array.isArray(state.files) ? state.files : [];
    filesView.hidden = files.length === 0;
    filesView.replaceChildren();
    if (files.length === 0) {
      return;
    }
    const title =
      files.length === 1
        ? label("changedOne")
        : label("changedMany").replace("{n}", String(files.length));
    const fold = foldNode("changed-files", "changed-files", title, false);
    const total = { added: 0, removed: 0 };
    files.forEach(function (file, index) {
      total.added += file.added;
      total.removed += file.removed;
      const row = el("div", "file-row");
      if (file.changed === true) {
        row.append(
          el("span", "file-name", file.display),
          el("span", "file-state", label("fileChanged")),
        );
      } else {
        const name = el("button", "file-name", file.display);
        name.title = label("fileShow");
        name.addEventListener("click", function () {
          post({ type: "showFileChanges", file: index });
        });
        row.append(name, countsNode(file.added, file.removed));
        if (file.created === true) {
          row.append(el("span", "file-state", label("fileCreated")));
        }
        if (file.partial === true) {
          row.append(el("span", "file-state", label("filePartial")));
        }
        // Lot P7f: a deletion, or a move with the path the file had.
        if (file.deleted === true) {
          row.append(el("span", "file-state", label("fileDeleted")));
        }
        if (typeof file.movedFrom === "string") {
          row.append(
            el("span", "file-state", label("fileMoved").replace("{from}", file.movedFrom)),
          );
        }
      }
      fold.append(row);
    });
    fold.children[0].append(countsNode(total.added, total.removed));
    if (
      files.some(function (file) {
        return file.changed !== true;
      })
    ) {
      const all = el("button", "command-button changed-review", label("changedReview"));
      all.addEventListener("click", function () {
        post({ type: "showChanges" });
      });
      fold.append(all);
    }
    filesView.append(fold);
  }

  /** The line of the user's list above the composer: how many, which, and how to empty it. */
  function drawCommands() {
    const note = typeof state.commandsNote === "string" ? state.commandsNote : "";
    commandsNote.textContent = note;
    commandsNote.hidden = note === "";
    const list = Array.isArray(state.commandList) ? state.commandList : [];
    commandListView.hidden = list.length === 0;
    commandListView.replaceChildren();
    if (list.length === 0) {
      return;
    }
    const title =
      list.length === 1 ? label("listOne") : label("listMany").replace("{n}", String(list.length));
    const fold = foldNode("command-list", "commands", title, false);
    // Lot P7l (D-120): each command's switch Run After Each Edit, at most three on.
    const hooks = Array.isArray(state.hooks) ? state.hooks : [];
    const paused = Array.isArray(state.hooksPaused) ? state.hooksPaused : [];
    for (const command of list) {
      const on = hooks.indexOf(command) >= 0;
      const row = el("div", "command-list-row");
      row.append(el("pre", "command-text", command));
      const hook = el(
        "button",
        "command-button hook-switch" + (on ? " on" : ""),
        label("hookSwitch"),
      );
      hook.title =
        on || hooks.length < HOOKS_AT_MOST ? label("hookSwitchTitle") : label("hookFull");
      hook.setAttribute("aria-pressed", on ? "true" : "false");
      hook.addEventListener("click", function () {
        post({ type: "hookSwitch", command: command, on: !on });
      });
      row.append(hook);
      if (on && paused.indexOf(command) >= 0) {
        row.append(el("span", "hook-paused", label("hookPausedMark")));
      }
      fold.append(row);
    }
    if (hooks.length > 0 && state.hooksOff === true) {
      fold.append(el("div", "hooks-off", label("hooksOff")));
    }
    const empty = el("button", "command-button empty", label("listEmpty"));
    empty.addEventListener("click", function () {
      post({ type: "emptyCommandList" });
    });
    fold.append(empty);
    commandListView.append(fold);
  }

  /** The copy icon under a finished answer: the click names the turn, the extension has the text. */
  function copyAnswerButton(index) {
    const button = el("button", "icon-button copy-answer");
    setIcon(button, "copy", "copyAnswer");
    button.addEventListener("click", function () {
      post({ type: "copyAnswer", turn: index });
      setIcon(button, "accept", "copied");
      setTimeout(function () {
        setIcon(button, "copy", "copyAnswer");
      }, COPIED_MS);
    });
    return button;
  }

  /**
   * One tool call: its icon, its verb and its path or query, a note, the decision buttons, and
   * (Lot P2t) why a change waits and the Undo of an applied edit. `place` names the call by its
   * turn, step and rank: `{ turn, round, call }`.
   */
  function callNode(call, place) {
    const status = CALL_STATUSES.indexOf(call.status) >= 0 ? call.status : "running";
    if (call.command && typeof call.command.text === "string") {
      return commandNode(call, status, place);
    }
    if (call.table && typeof call.table.question === "string") {
      return calculationNode(call, status);
    }
    if (call.question && typeof call.question.question === "string") {
      return questionNode(call, status);
    }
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
      if (typeof call.risk === "string" && call.risk !== "") {
        node.append(el("div", "tool-risk", call.risk));
      }
      if (call.review && Array.isArray(call.review.changes)) {
        node.append(reviewNode(call.review));
      }
    }
    if (call.undo === true && place) {
      const undo = el("button", "icon-button undo-edit");
      setIcon(undo, "undo", "undo");
      undo.addEventListener("click", function () {
        if (!busy()) {
          post({ type: "undoEdit", turn: place.turn, round: place.round, call: place.call });
        }
      });
      node.append(undo);
    }
    // Lot P7l (D-120): what the hooks did after this edit, each with Show while its terminal is.
    if (Array.isArray(call.hooks) && place) {
      call.hooks.forEach(function (hook, index) {
        if (!hook || typeof hook.text !== "string") {
          return;
        }
        const end = HOOK_ENDS.indexOf(hook.end) >= 0 ? hook.end : "unknown";
        const line = el("div", "hook-line " + end, hook.text);
        if (hook.show === true) {
          const show = el("button", "command-button hook-show", label("hookShow"));
          show.title = label("hookShowTitle");
          show.addEventListener("click", function () {
            post({
              type: "hookShow",
              turn: place.turn,
              round: place.round,
              call: place.call,
              hook: index,
            });
          });
          line.append(show);
        }
        node.append(line);
      });
    }
    return node;
  }

  // Lot P7l (D-120): a hook's ends, as `commands.HOOK_ENDS`, and how many hooks a project has at most.
  const HOOK_ENDS = ["passed", "failed", "unknown", "timeout", "stopped", "refused", "no_terminal"];
  const HOOKS_AT_MOST = 3;

  // Lot P2t: the agent's modes, in the order of the menu and of Shift+Tab.
  const MODES = ["manual", "edit", "plan", "auto"];
  const MODE_LABELS = {
    manual: "modeManual",
    edit: "modeEdit",
    plan: "modePlan",
    auto: "modeAuto",
  };

  function currentMode() {
    return state !== undefined && MODES.indexOf(state.mode) >= 0 ? state.mode : "manual";
  }

  /** The modes need the tools: while the line under the conversation says they are off, none. */
  function modesOff() {
    return state === undefined || Boolean(state.toolsNote);
  }

  /** The plan's choices under its answer: carry it out in a mode, or keep planning. */
  function planChoicesNode(turn) {
    const node = el("div", "plan-choices");
    // Lot P8f (D-100): the plan as a document beside, then what Start will send from it.
    if (turn.planOpen === true) {
      const open = el("button", "plan-choice plan-open", label("planOpen"));
      open.title = label("planOpenTitle");
      open.addEventListener("click", function () {
        if (!busy()) {
          post({ type: "openPlan" });
        }
      });
      node.append(open);
    }
    if (typeof turn.planDocument === "string") {
      node.append(el("div", "plan-document-line", turn.planDocument));
    }
    node.append(el("span", "plan-choices-title", label("planChoices")));
    const choices = [
      ["manual", "planStartManual"],
      ["edit", "planStartEdit"],
      ["auto", "planStartAuto"],
    ];
    for (const choice of choices) {
      const button = el("button", "plan-choice " + choice[0]);
      button.append(icon(choice[0]), el("span", undefined, label(choice[1])));
      button.addEventListener("click", function () {
        if (!busy()) {
          post({ type: "carryOutPlan", mode: choice[0] });
        }
      });
      node.append(button);
    }
    const keep = el("button", "plan-choice keep", label("planKeep"));
    keep.addEventListener("click", function () {
      input.focus();
    });
    node.append(keep);
    if (typeof turn.planDocument === "string") {
      const revise = el("button", "plan-choice revise", label("planRevise"));
      revise.addEventListener("click", function () {
        if (!busy()) {
          post({ type: "revisePlan" });
        }
      });
      node.append(revise);
    }
    return node;
  }

  function appendBlocks(body, blocks, place) {
    for (const block of blocks || []) {
      body.append(blockNode(block, place));
    }
  }

  // Lot P2s (D-055): the living answer. `full` is the default; the setting only changes what is
  // drawn here, nothing of it is ever sent to the model.
  const FINISHED_CALLS = ["done", "failed", "accepted", "rejected", "stopped"];
  /** Finished calls of one kind in a row become one node when there are at least this many. */
  const GROUP_MIN_CALLS = 4;
  /** A step shows its time from this long, in milliseconds. */
  const STEP_TIME_MIN_MS = 2000;
  // The folds the user opened, by a key made of the turn and the part, so a redraw keeps them open.
  const openFolds = new Set();

  function progress() {
    return state !== undefined && (state.progress === "reduced" || state.progress === "off")
      ? state.progress
      : "full";
  }

  /** A `details` that remembers, through `openFolds`, whether the user opened it. */
  function foldNode(className, key, title, forceOpen) {
    const fold = el("details", className);
    fold.append(el("summary", className + "-title", title));
    if (forceOpen || openFolds.has(key)) {
      fold.open = true;
    }
    fold.addEventListener("toggle", function () {
      if (forceOpen) {
        return;
      }
      if (fold.open) {
        openFolds.add(key);
      } else {
        openFolds.delete(key);
      }
    });
    return fold;
  }

  /** A step's time as `m:ss` or seconds: no sentence of its own, so nothing to translate. */
  function stepTime(ms) {
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) {
      return seconds + " " + label("seconds");
    }
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  function reasoningNode(text, key) {
    const fold = foldNode("step-reasoning", key, label("thought"), false);
    fold.append(el("div", "reasoning-text", text));
    return fold;
  }

  /** Three dots that rise in turn (CSS only: no timer runs for them). */
  function dotsNode() {
    const dots = el("span", "dots");
    dots.setAttribute("aria-hidden", "true");
    dots.append(el("span", "dot"), el("span", "dot"), el("span", "dot"));
    return dots;
  }

  /** One step: the text before its calls, then its calls (with its reasoning and its time). */
  function appendRound(into, round, roundIndex, index, place) {
    appendBlocks(into, round.blocks, place);
    const calls = el("div", "tool-calls");
    if (typeof round.reasoning === "string" && round.reasoning !== "") {
      calls.append(reasoningNode(round.reasoning, index + ":r" + roundIndex));
    }
    let last = undefined;
    (round.calls || []).forEach(function (call, callIndex) {
      last = callNode(call, { turn: index, round: roundIndex, call: callIndex });
      calls.append(last);
    });
    if (
      last !== undefined &&
      typeof round.ms === "number" &&
      round.ms >= STEP_TIME_MIN_MS &&
      FINISHED_CALLS.indexOf(round.calls[round.calls.length - 1].status) >= 0
    ) {
      last.append(el("span", "step-time", stepTime(round.ms)));
    }
    into.append(calls);
    // Lot M1: an answer the panel sent back once to be corrected, and why, under its words.
    if (typeof round.sentBack === "string" && round.sentBack !== "") {
      into.append(el("div", "table-warning sent-back", round.sentBack));
    }
    // Lot M3: the panel ran the new tests of a mission, then asked for the implementation.
    if (typeof round.nextStep === "string" && round.nextStep !== "") {
      into.append(el("div", "mission-note next-step", round.nextStep));
    }
    // Lot P4d: the user's message that joined the answer after this step, where it came in.
    if (typeof round.joined === "string" && round.joined !== "") {
      const joined = el("div", "joined");
      joined.append(el("div", "joined-label", label("joinedLabel")));
      joined.append(el("div", "user-text", round.joined));
      into.append(joined);
    }
  }

  /** The key of the label that titles a round's group, when the whole round can join one. */
  function groupKey(round) {
    if (!round.calls || round.calls.length === 0) {
      return undefined;
    }
    if (round.blocks && round.blocks.length > 0) {
      return undefined;
    }
    let key = undefined;
    for (const call of round.calls) {
      // An edit stays visible: its Undo and its reason must not hide in a fold.
      if (
        FINISHED_CALLS.indexOf(call.status) < 0 ||
        call.undo === true ||
        call.risk ||
        // Lot P7l: and an edit after which hooks ran, with their line.
        call.hooks ||
        // Lot P5b: a command stays visible too, with how it ended.
        call.command ||
        call.icon === "edit" ||
        typeof call.group !== "string" ||
        label(call.group) === ""
      ) {
        return undefined;
      }
      if (key === undefined) {
        key = call.group;
      } else if (key !== call.group) {
        return undefined;
      }
    }
    return key;
  }

  /** The steps as single rounds and as groups of finished calls of one kind in a row. */
  function segmentsOf(steps) {
    const out = [];
    let start = 0;
    while (start < steps.length) {
      const key = groupKey(steps[start]);
      if (key === undefined) {
        out.push({ round: start });
        start += 1;
        continue;
      }
      let end = start;
      let count = 0;
      let failed = 0;
      while (end < steps.length && groupKey(steps[end]) === key) {
        count += steps[end].calls.length;
        for (const call of steps[end].calls) {
          if (call.status === "failed") {
            failed += 1;
          }
        }
        end += 1;
      }
      if (count >= GROUP_MIN_CALLS) {
        out.push({ from: start, to: end, key: key, count: count, failed: failed });
      } else {
        for (let round = start; round < end; round++) {
          out.push({ round: round });
        }
      }
      start = end;
    }
    return out;
  }

  /** The steps of an answer, drawn into `into`: many alike in a row fold into one node. */
  function appendSteps(into, steps, index, place) {
    for (const segment of segmentsOf(steps)) {
      if (segment.round !== undefined) {
        appendRound(into, steps[segment.round], segment.round, index, place);
        continue;
      }
      let title = label(segment.key).replace("{n}", String(segment.count));
      // A closed group never looks clean when a call inside it failed: the node and the title say so.
      if (segment.failed > 0 && label("groupFailed") !== "") {
        title +=
          " " +
          String.fromCharCode(0xb7) +
          " " +
          label("groupFailed").replace("{n}", String(segment.failed));
      }
      const group = foldNode("tool-group", index + ":g" + segment.from, title, false);
      if (segment.failed > 0) {
        group.className += " failed";
      }
      const inner = el("div", "group-body");
      for (let round = segment.from; round < segment.to; round++) {
        appendRound(inner, steps[round], round, index, place);
      }
      group.append(inner);
      into.append(group);
    }
  }

  // Lot P2k: the actions of the menu at a user's message, in its order, with their labels; the
  // first three are the reference extension's, a line separates the reference terminal's.
  const MESSAGE_ACTIONS = [
    { action: "fork", key: "actionFork" },
    { action: "rewind", key: "actionRewind", code: true },
    { action: "fork_rewind", key: "actionForkRewind", code: true },
    { action: "restore", key: "actionRestore", separated: true },
    { action: "restore_rewind", key: "actionRestoreRewind", code: true },
    { action: "summarize", key: "actionSummarize", summary: true },
  ];
  // The message whose menu is open (its place), or -1; it stays open across a redraw.
  let openMenu = -1;

  /** Why an action of a message's menu cannot be used now, or "" when it can. */
  function actionReason(turn, entry) {
    if (busy() || !turn.menu) {
      return label("busyReason");
    }
    if (entry.code && turn.menu.code !== true) {
      return label("noCodeReason");
    }
    if (entry.summary && turn.menu.summarize !== true) {
      return label("noSummaryReason");
    }
    return "";
  }

  function messageMenuItems(menu) {
    return Array.prototype.filter.call(menu.children, function (child) {
      return child.getAttribute && child.getAttribute("role") === "menuitem";
    });
  }

  /** Arrows move between the actions, Escape closes the menu (focus back on its button). */
  function onMessageMenuKey(event, menu, button) {
    const items = messageMenuItems(menu);
    const at = items.indexOf(event.currentTarget || event.target);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : items.length - 1;
      const next = items[(Math.max(0, at) + step) % items.length];
      if (next && next.focus) {
        next.focus();
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeMessageMenu(true);
      if (button.focus) {
        button.focus();
      }
    } else if (event.key === "Tab") {
      closeMessageMenu(false);
    }
  }

  /** The menu of a message: each action with its line, or why it cannot be used now. */
  function messageMenuNode(turn, index, button) {
    const menu = el("div", "message-menu");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", label("messageActions"));
    for (const entry of MESSAGE_ACTIONS) {
      if (entry.separated) {
        menu.append(el("div", "message-menu-separator"));
      }
      const reason = actionReason(turn, entry);
      const item = el("button", "message-menu-item " + entry.action + (reason ? " off" : ""));
      item.setAttribute("role", "menuitem");
      item.setAttribute("data-action", entry.action);
      // Not `disabled`: the reason must stay readable, and the arrows must reach every entry.
      item.setAttribute("aria-disabled", reason ? "true" : "false");
      const text = el("span", "message-menu-text");
      text.append(
        el("span", "message-menu-name", label(entry.key)),
        el("span", "message-menu-line", reason || label(entry.key + "Line")),
      );
      item.append(text);
      item.addEventListener("click", function () {
        if (actionReason(turn, entry) !== "") {
          return;
        }
        closeMessageMenu(false);
        post({ type: "checkpoint", turn: index, action: entry.action });
      });
      item.addEventListener("keydown", function (event) {
        onMessageMenuKey(event, menu, button);
      });
      menu.append(item);
    }
    // Lot P8g (D-102): keep the message as a rule, where the editor can show its box.
    if (turn.menu && turn.menu.remember === true) {
      menu.append(el("div", "message-menu-separator"));
      const item = el("button", "message-menu-item remember");
      item.setAttribute("role", "menuitem");
      item.setAttribute("data-action", "remember");
      item.setAttribute("aria-disabled", "false");
      const text = el("span", "message-menu-text");
      text.append(
        el("span", "message-menu-name", label("rememberThis")),
        el("span", "message-menu-line", label("rememberThisLine")),
      );
      item.append(text);
      item.addEventListener("click", function () {
        closeMessageMenu(false);
        post({ type: "remember", turn: index });
      });
      item.addEventListener("keydown", function (event) {
        onMessageMenuKey(event, menu, button);
      });
      menu.append(item);
    }
    // Lot P5b: a command ran after this message: going back does not undo what it did.
    if (turn.menu && turn.menu.commands === true) {
      menu.append(el("div", "message-menu-note", label("commandsAfter")));
    }
    return menu;
  }

  /** Lot P2k: the button at the right of a user's message, and its menu when it is open. */
  function appendMessageActions(node, turn, index) {
    const button = el("button", "icon-button message-actions");
    button.append(icon("undo"));
    button.title = label("messageActions");
    button.setAttribute("aria-label", label("messageActions"));
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", openMenu === index ? "true" : "false");
    button.addEventListener("click", function () {
      if (openMenu === index) {
        closeMessageMenu(true);
        return;
      }
      closeMessageMenu(false);
      openMenu = index;
      const menu = messageMenuNode(turn, index, button);
      node.append(menu);
      button.setAttribute("aria-expanded", "true");
      const first = messageMenuItems(menu).find(function (item) {
        return item.getAttribute("aria-disabled") !== "true";
      });
      const target = first || messageMenuItems(menu)[0];
      if (target && target.focus) {
        target.focus();
      }
    });
    button.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeMessageMenu(true);
      }
    });
    node.append(button);
    if (openMenu === index) {
      node.append(messageMenuNode(turn, index, button));
    }
  }

  /** Closes the open menu of a message, if any. */
  function closeMessageMenu(focusButton) {
    if (openMenu < 0) {
      return;
    }
    const node = turnNodes[openMenu];
    openMenu = -1;
    if (!node) {
      return;
    }
    const kept = Array.prototype.filter.call(node.children, function (child) {
      return child.className !== "message-menu";
    });
    node.replaceChildren.apply(node, kept);
    const button = kept.find(function (child) {
      return typeof child.className === "string" && child.className.indexOf("message-actions") >= 0;
    });
    if (button) {
      button.setAttribute("aria-expanded", "false");
      if (focusButton && button.focus) {
        button.focus();
      }
    }
  }

  /** Lot P8j: the elements below `root`, depth first (texts left out). */
  function elementsOf(root) {
    const out = [];
    for (const child of Array.from(root.children)) {
      if (child.nodeType === 1) {
        out.push(child, ...elementsOf(child));
      }
    }
    return out;
  }

  /**
   * Lot P8j (D-105): where the keyboard is in the conversation, said so that it survives a redraw:
   * the message, and the element's kind and rank among its kind in that message. `undefined` when
   * the focus is elsewhere (the composer, a menu): a redraw then never moves it.
   */
  function focusPlace() {
    const active = document.activeElement;
    if (!active || !turnsView.contains(active)) {
      return undefined;
    }
    const turn = turnNodes.findIndex(function (node) {
      return node === active || node.contains(active);
    });
    if (turn < 0) {
      return undefined;
    }
    const same = elementsOf(turnNodes[turn]).filter(function (node) {
      return node.tagName === active.tagName && node.className === active.className;
    });
    return {
      turn: turn,
      tag: active.tagName,
      kind: active.className,
      rank: same.indexOf(active),
    };
  }

  /**
   * Lot P8j: the keyboard back on the same element of the same message, or on the message's
   * heading when that element is gone (a card answered), never lost to the page's body. Nothing
   * when the focus is already in the conversation (a restorer of a lot before put it there).
   */
  function restoreFocus(place) {
    if (place === undefined) {
      return;
    }
    const now = document.activeElement;
    if (now && turnsView.contains(now)) {
      return;
    }
    const node = turnNodes[place.turn];
    if (node === undefined) {
      return;
    }
    const elements = elementsOf(node);
    const same = elements.filter(function (element) {
      return element.tagName === place.tag && element.className === place.kind;
    });
    const target =
      place.rank >= 0 && same[place.rank] !== undefined
        ? same[place.rank]
        : elements.find(function (element) {
            return element.className === "turn-heading";
          });
    if (target !== undefined) {
      target.focus({ preventScroll: true });
    }
  }

  /**
   * Lot P8j (D-105): a message's heading, for a screen reader alone: no text of its own (what the
   * message says stays its text), its name is its label; Go to the Last Answer focuses it.
   */
  function turnHeading(name) {
    const heading = el("div", "turn-heading");
    heading.setAttribute("role", "heading");
    heading.setAttribute("aria-level", "2");
    heading.setAttribute("aria-label", name);
    heading.tabIndex = -1;
    return heading;
  }

  /**
   * Lot M2: the mission's card: a region named for a screen reader, its heading, the counts, one
   * list item per requirement with its state in words (never the color alone), and its buttons,
   * reached with Tab as any other. A click names the mission by its message's index.
   */
  function missionCard(mission) {
    const card = el("section", "mission mission-" + String(mission.state));
    card.setAttribute("aria-label", label("missionRegion"));
    const title = el("div", "mission-title", label("missionTitle"));
    title.setAttribute("role", "heading");
    title.setAttribute("aria-level", "3");
    card.append(title);
    card.append(el("div", "mission-line", String(mission.line || "")));
    card.append(el("div", "mission-note", String(mission.note || "")));
    const request = mission.request;
    const list = el("ul", "mission-requirements");
    for (const requirement of Array.isArray(mission.requirements) ? mission.requirements : []) {
      const item = el("li", "requirement requirement-" + String(requirement.state));
      const head = el("div", "requirement-head");
      head.append(el("span", "requirement-id", String(requirement.id)));
      head.append(el("span", "requirement-text", String(requirement.text)));
      head.append(el("span", "requirement-state", String(requirement.stateText)));
      if (requirement.optional === true) {
        head.append(el("span", "requirement-optional", label("missionOptional")));
      }
      if (Array.isArray(requirement.after) && requirement.after.length > 0) {
        head.append(
          el(
            "span",
            "requirement-after",
            label("missionAfter") + " " + requirement.after.join(", "),
          ),
        );
      }
      item.append(head);
      if (typeof requirement.note === "string") {
        item.append(el("div", "requirement-note", requirement.note));
      }
      // Lot M3: the requirement's newest check, in sight without Details.
      if (typeof requirement.check === "string" && requirement.check !== "") {
        item.append(el("div", "requirement-check", requirement.check));
      }
      // Lot M4: its step changed another requirement's files instead.
      if (typeof requirement.offTopic === "string" && requirement.offTopic !== "") {
        item.append(el("div", "requirement-off-topic", requirement.offTopic));
      }
      const actions = el("div", "requirement-actions");
      const details = el(
        "button",
        "mission-details",
        requirement.shown ? label("missionHide") : label("missionDetails"),
      );
      details.title = label("missionDetailsTitle");
      details.setAttribute("aria-expanded", requirement.shown ? "true" : "false");
      details.addEventListener("click", function () {
        post({ type: "missionShow", turn: request, requirement: requirement.id });
      });
      actions.append(details);
      if (requirement.defer === true) {
        const defer = el("button", "mission-defer", label("missionDefer"));
        defer.title = label("missionDeferTitle");
        defer.setAttribute("aria-label", label("missionDefer") + " " + String(requirement.id));
        defer.addEventListener("click", function () {
          if (!busy()) {
            post({ type: "missionDefer", turn: request, requirement: requirement.id });
          }
        });
        actions.append(defer);
      }
      item.append(actions);
      if (requirement.shown) {
        const shown = el("div", "requirement-details");
        const rows = [
          [label("missionDoneWhen"), requirement.shown.doneWhen],
          [label("missionFiles"), requirement.shown.files],
          [label("missionChecks"), requirement.shown.checks],
        ];
        for (const row of rows) {
          const values = Array.isArray(row[1]) ? row[1] : [];
          const line = el("div", "requirement-detail");
          line.append(el("span", "requirement-detail-name", row[0]));
          line.append(
            el(
              "span",
              "requirement-detail-value",
              values.length > 0
                ? values.join("; ")
                : row[0] === label("missionChecks")
                  ? label("missionNoCheck")
                  : "-",
            ),
          );
          shown.append(line);
        }
        item.append(shown);
      }
      list.append(item);
    }
    card.append(list);
    // Lot M3: the engine's lines about the whole mission, one line each.
    if (Array.isArray(mission.facts)) {
      for (const fact of mission.facts) {
        if (typeof fact === "string" && fact !== "") {
          card.append(el("div", "mission-fact", fact));
        }
      }
    }
    // Lot M4: the completion gate's verdict, once the work ended.
    if (typeof mission.gate === "string" && mission.gate !== "") {
      card.append(el("div", "mission-gate", mission.gate));
    }
    if (Array.isArray(mission.uncovered) && mission.uncovered.length > 0) {
      const uncovered = el("div", "mission-uncovered");
      uncovered.append(el("div", "mission-uncovered-lead", label("missionUncovered")));
      for (const sentence of mission.uncovered) {
        const row = el("div", "mission-sentence");
        row.append(el("span", "mission-sentence-text", String(sentence.text)));
        if (sentence.cover === true) {
          const cover = el("button", "mission-cover", label("missionCover"));
          cover.title = label("missionCoverTitle");
          cover.addEventListener("click", function () {
            if (!busy()) {
              post({ type: "missionCover", turn: request, sentence: sentence.index });
            }
          });
          row.append(cover);
        }
        uncovered.append(row);
      }
      card.append(uncovered);
    }
    if (mission.start === true || mission.edit === true) {
      const buttons = el("div", "mission-buttons");
      if (mission.start === true) {
        const start = el("button", "mission-start", label("missionStart"));
        start.title = label("missionStartTitle");
        start.addEventListener("click", function () {
          if (!busy()) {
            post({ type: "missionApprove", turn: request });
          }
        });
        buttons.append(start);
      }
      if (mission.edit === true) {
        const edit = el("button", "mission-edit", label("missionEdit"));
        edit.title = label("missionEditTitle");
        edit.addEventListener("click", function () {
          if (!busy()) {
            post({ type: "missionEdit", turn: request });
          }
        });
        buttons.append(edit);
      }
      card.append(buttons);
    }
    return card;
  }

  /** One turn; `index` is its place in the conversation, which names its code blocks. */
  function turnNode(turn, index) {
    if (turn.role === "user") {
      const node = el("div", "turn user");
      if (Array.isArray(turn.images) && turn.images.length > 0) {
        node.append(userImages(turn.images, index));
      }
      // Lot P8j (D-105): the heading a screen reader jumps to; after the images, which stay the
      // message's first part (they sit above its text).
      node.append(turnHeading(label("headingYou")));
      node.append(el("div", "user-text", turn.text));
      // Lot P2f: the files and folders the message referred to, as small marks.
      if (Array.isArray(turn.mentions) && turn.mentions.length > 0) {
        node.append(userMentionsNode(turn, index));
      }
      // Lot P2t: the mode the message was sent with, discreetly, when it was not Manual.
      if (MODE_LABELS[turn.mode] && turn.mode !== "manual") {
        const mode = el("div", "user-mode " + turn.mode);
        mode.append(icon(turn.mode), el("span", undefined, label(MODE_LABELS[turn.mode])));
        node.append(mode);
      }
      // Lot P2k: the button at the message's right (on hover and on focus) and its menu.
      appendMessageActions(node, turn, index);
      return node;
    }
    const node = el("div", "turn assistant" + (turn.pending ? " pending" : ""));
    node.title = turn.model;
    // Lot P8j (D-105): the answer's heading names the model that wrote it.
    node.append(
      turnHeading(
        label("headingAnswer") + (typeof turn.model === "string" ? " " + turn.model : ""),
      ),
    );
    // Lot P2d: the summary of the earlier messages, folded, above the answer it was written for.
    if (turn.summary && typeof turn.summary.title === "string") {
      const fold = el("details", "summary");
      fold.append(el("summary", "summary-title", turn.summary.title));
      const text = el("div", "summary-text");
      // No place: a code block of the summary has no copy icon (it is not counted by the extension).
      appendBlocks(text, turn.summary.blocks, undefined);
      fold.append(text);
      node.append(fold);
    }
    const mode = progress();
    const steps = turn.steps || [];
    // Lot P2s: with the display off the steps of the answer that is coming wait behind one line,
    // and an answer that ended after many steps folds them into the line that closes it.
    const folded =
      steps.length > 0 && (typeof turn.worked === "string" || (turn.pending && mode === "off"));
    const threaded = steps.length > 0 && mode !== "off";
    // The line runs beside the steps wherever they are drawn: not beside the final text of an
    // answer whose steps are folded away.
    const inline = threaded && !folded;
    const body = el(
      "div",
      "answer" + (inline ? " threaded" : "") + (inline && turn.pending ? " live" : ""),
    );
    // The steps' code blocks come first, in the order the extension counts them.
    const place = { turn: index, code: 0 };
    if (folded) {
      const waiting = steps.some(function (round) {
        return (round.calls || []).some(function (call) {
          return call.status === "awaiting" || (call.command && call.command.state !== "ended");
        });
      });
      const title =
        typeof turn.worked === "string"
          ? turn.worked
          : label("workingSteps").replace("{n}", String(steps.length));
      // A change that waits for the user is never hidden, nor a command that waits or runs: the
      // fold is open meanwhile.
      const work = foldNode("work", index + ":work", title, waiting);
      const inner = el("div", "work-body" + (threaded ? " threaded" : ""));
      // Lot P4f: unfolded, the line says first where the time went.
      if (typeof turn.timings === "string") {
        inner.append(el("div", "timings", turn.timings));
      }
      appendSteps(inner, steps, index, place);
      // The reasoning of the last step belongs to the work: it folds with the rest.
      if (!turn.pending && typeof turn.reasoning === "string" && turn.reasoning !== "") {
        inner.append(reasoningNode(turn.reasoning, index + ":final"));
      }
      work.append(inner);
      node.append(work);
      // Lot P8g (step 0, D-102): the questions the user answered stay in sight, below the line.
      if (Array.isArray(turn.answered) && turn.answered.length > 0) {
        const answered = el("div", "answered-questions");
        for (const call of turn.answered) {
          if (call && call.question && typeof call.question.question === "string") {
            const status = CALL_STATUSES.indexOf(call.status) >= 0 ? call.status : "done";
            answered.append(questionNode(call, status));
          }
        }
        node.append(answered);
      }
    } else {
      appendSteps(body, steps, index, place);
      // Lot P2s: the reasoning that came before the final text, folded, above it.
      if (!turn.pending && typeof turn.reasoning === "string" && turn.reasoning !== "") {
        node.append(reasoningNode(turn.reasoning, index + ":final"));
      }
    }
    appendBlocks(body, turn.blocks, place);
    node.append(body);
    // Lot P6d: the edits the user refused, said by the panel under what the model says of them.
    if (!turn.pending && typeof turn.refusedEdits === "string") {
      node.append(el("div", "refused-edits", turn.refusedEdits));
    }
    // Lot P7e: every edit failed, whatever the model says it changed.
    if (!turn.pending && typeof turn.failedEdits === "string") {
      node.append(el("div", "table-warning failed-edits", turn.failedEdits));
    }
    // Lot P7a: the addresses nobody opened, said whatever the model claims.
    if (!turn.pending && typeof turn.unopened === "string") {
      node.append(el("div", "table-warning unopened", turn.unopened));
    }
    // Lot P8e: an answer about a spreadsheet written without the desktop application's figures.
    if (!turn.pending && typeof turn.tablesMissing === "string") {
      node.append(el("div", "table-warning tables-missing", turn.tablesMissing));
    }
    // Lot P6c: a figure that may not be the one asked, said where a folded card cannot hide it.
    if (!turn.pending && typeof turn.tableDoubt === "string") {
      node.append(el("div", "table-warning table-doubt", turn.tableDoubt));
    }
    // Lot P5b: how the last command ended, said by the panel beside what the model says of it.
    if (!turn.pending && turn.lastCommand && typeof turn.lastCommand.line === "string") {
      node.append(
        el(
          "div",
          "last-command" + (turn.lastCommand.passed === true ? " passed" : ""),
          turn.lastCommand.line,
        ),
      );
    }
    // Lot M1: what the answer claims and its steps do not bear out, said by the panel.
    if (!turn.pending && turn.claims && typeof turn.claims.line === "string") {
      node.append(
        el(
          "div",
          "claims-line" + (turn.claims.contradicted === true ? " contradicted" : ""),
          turn.claims.line,
        ),
      );
    }
    // Lot P8a: what was checked after the answer's last change, said by the panel from its steps.
    if (!turn.pending && turn.check && typeof turn.check.line === "string") {
      const verdict = typeof turn.check.verdict === "string" ? turn.check.verdict : "";
      const line = el("div", "check-line " + verdict);
      line.append(el("span", "check-text", turn.check.line));
      if (turn.check.checkNow === true) {
        const button = el("button", "check-now", label("checkNow"));
        button.title = label("checkNowTitle");
        button.addEventListener("click", function () {
          if (!busy()) {
            post({ type: "checkNow", turn: index });
          }
        });
        line.append(button);
      }
      node.append(line);
    }
    // Lot M2: the card of the mission, under the answer that listed it or works on it.
    if (state && state.mission && state.mission.turn === index) {
      node.append(missionCard(state.mission));
    }
    // Lot P5b: copy the whole answer, once it ended with a text.
    if (!turn.pending && Array.isArray(turn.blocks) && turn.blocks.length > 0) {
      node.append(copyAnswerButton(index));
    }
    // Lot P4f: an answer with no folded work says where its time went under its text.
    if (!folded && !turn.pending && typeof turn.timings === "string") {
      node.append(el("div", "timings", turn.timings));
    }
    if (turn.pending) {
      // Lot P2s: the newest lines of the reasoning that is coming, faded (display `full` only).
      if (mode === "full" && typeof turn.reasoning === "string" && turn.reasoning !== "") {
        node.append(el("div", "live-reasoning", turn.reasoning));
      }
      const phase = el("div", "phase");
      phase.append(el("span", "pulse"), el("span", "phase-text"), dotsNode());
      node.append(phase);
      phaseNode = phase;
    }
    // Lot P2d: requests the engine failed were sent again.
    if (turn.resendNote) {
      node.append(el("div", "note resend-note", turn.resendNote));
    }
    if (NOTES[turn.note]) {
      node.append(el("div", "note", label(NOTES[turn.note])));
    }
    if (turn.failure) {
      node.append(el("div", "failure", turn.failure));
    }
    // Lot P4d: part of the message did not reach the model: its whole text can come back.
    if (turn.textBack && typeof turn.textBack.line === "string") {
      const back = el("div", "text-back");
      back.append(el("span", "text-back-line", turn.textBack.line));
      const button = el("button", "text-back-button", label("textBackButton"));
      const asked = turn.textBack.turn;
      button.addEventListener("click", function () {
        if (!busy()) {
          post({ type: "textBack", turn: asked });
        }
      });
      back.append(button);
      node.append(back);
    }
    // Lot P2d: an answer stopped at the step limit or by the engine can go on, under what says so.
    if (turn.canContinue === true) {
      const button = el("button", "continue", label("continueTask"));
      button.addEventListener("click", function () {
        if (!busy()) {
          post({ type: "continue" });
        }
      });
      node.append(button);
    }
    // Lot P7g: how the commands sent to the background ended, said by the panel.
    for (const sentence of Array.isArray(turn.backgroundEnds) ? turn.backgroundEnds : []) {
      node.append(el("div", "note background-end", sentence));
    }
    // Lot P2k: what became of the files each time the user went back after this answer.
    for (const sentence of Array.isArray(turn.checkpointNotes) ? turn.checkpointNotes : []) {
      node.append(el("div", "note checkpoint-note", sentence));
    }
    // Lot P2t: undo every edit of this answer that can still be undone, newest first.
    if (turn.canUndoAll === true) {
      const undoAll = el("button", "undo-all");
      undoAll.append(icon("undo"), el("span", undefined, label("undoAll")));
      undoAll.addEventListener("click", function () {
        if (!busy()) {
          post({ type: "undoAll", turn: index });
        }
      });
      node.append(undoAll);
    }
    // Lot P2t: the last answer, a plan, offers to carry it out.
    if (turn.planChoices === true) {
      node.append(planChoicesNode(turn));
    }
    return node;
  }

  function nearBottom() {
    return turnsView.scrollHeight - turnsView.scrollTop - turnsView.clientHeight < NEAR_BOTTOM_PX;
  }

  function scrollToEnd() {
    turnsView.scrollTop = turnsView.scrollHeight;
  }

  // The conversation is never cut at the bottom: whatever grows under it (a line, images waiting,
  // a taller input) or narrows the panel shrinks its space, so a reader who was at the end is
  // scrolled there again. A reader who scrolled up is left there.
  let atEnd = true;
  turnsView.addEventListener("scroll", function () {
    atEnd = nearBottom();
  });
  if (typeof ResizeObserver === "function") {
    const sizes = new ResizeObserver(function () {
      if (atEnd) {
        scrollToEnd();
      }
      // Lot P4i: an enlarged image follows the panel's size.
      fitViewed();
    });
    sizes.observe(turnsView);
    sizes.observe(viewerStage);
  }

  function drawTurns() {
    const follow = nearBottom();
    // Lot P8j (D-105): where the keyboard was in the conversation, if it was there at all.
    const keyboardPlace = focusPlace();
    // Lot P4i: each line of images keeps its scroll position through the redraw, and an image that
    // had the focus keeps it.
    const scrolled = [];
    for (const [key, row] of imageRows) {
      if (row.scrollLeft > 0) {
        scrolled.push({ key: key, left: row.scrollLeft });
      }
    }
    imageRows.clear();
    let focused = undefined;
    for (const [key, button] of thumbButtons) {
      if (button === document.activeElement) {
        focused = key;
      }
    }
    // Lot P5c: the list of changes keeps its place, and the keyboard the button it is on.
    const listTop = changesList === undefined ? 0 : changesList.scrollTop;
    let choice = undefined;
    for (const [key, button] of changeButtons) {
      if (button === document.activeElement) {
        choice = key;
      }
    }
    changesList = undefined;
    changeButtons.clear();
    // Lot P8f: the question's card keeps the button or the field the keyboard is on.
    let questionKey = undefined;
    for (const [key, button] of questionButtons) {
      if (button === document.activeElement) {
        questionKey = key;
      }
    }
    const inField = questionField !== undefined && questionField === document.activeElement;
    questionButtons.clear();
    questionField = undefined;
    questionAsk = undefined;
    turnsView.replaceChildren();
    turnNodes = [];
    phaseNode = undefined;
    liveCommand = undefined;
    // Lot P2k: a message's menu stays open across a redraw while its message is still there.
    const menuTurn = state.turns[openMenu];
    if (!menuTurn || menuTurn.role !== "user") {
      openMenu = -1;
    }
    for (let index = 0; index < state.turns.length; index++) {
      const turn = state.turns[index];
      // Lot P2k: the messages before this one were summarised at the user's request.
      if (turn.role === "user" && turn.summarized === true) {
        turnsView.append(el("div", "summarized-mark", label("summarized")));
      }
      const node = turnNode(turn, index);
      turnNodes.push(node);
      turnsView.append(node);
    }
    for (const place of scrolled) {
      const row = imageRows.get(place.key);
      if (row) {
        row.scrollLeft = place.left;
      }
    }
    // Lot P8j: the keyboard goes back where it was; the restorers below, more precise, come after.
    restoreFocus(keyboardPlace);
    if (focused !== undefined && thumbButtons.get(focused) !== document.activeElement) {
      thumbButtons.get(focused).focus({ preventScroll: true });
    }
    if (changesList !== undefined && listTop > 0) {
      changesList.scrollTop = listTop;
    }
    if (choice !== undefined && changeButtons.has(choice)) {
      changeButtons.get(choice).focus({ preventScroll: true });
    }
    // Lot P8f: a new question takes the keyboard on its first choice, unless the user is typing.
    if (inField && questionField !== undefined) {
      questionField.focus({ preventScroll: true });
    } else if (questionKey !== undefined && questionButtons.has(questionKey)) {
      questionButtons.get(questionKey).focus({ preventScroll: true });
    } else if (questionAsk !== undefined && questionAsk !== questionFocused) {
      questionFocused = questionAsk;
      const typing = document.activeElement === input && input.value.trim() !== "";
      const first = questionButtons.get(questionAsk + ":0");
      if (!typing && first !== undefined) {
        first.focus({ preventScroll: true });
      }
    }
    showNewestOutput();
    if (follow || busy()) {
      scrollToEnd();
    }
  }

  // --- Lot P4e (D-069): the conversation tabs -----------------------------------------------------

  /** The last strip the extension sent (`undefined`: no tabs, the title shows as before). */
  let strip = undefined;
  /** The tab whose name is an input (a double click or F2), and what is typed in it. */
  let renaming = undefined;
  let renameValue = "";
  /** A tab was just entered: its state is drawn from its end. */
  let tabEntered = false;
  let drawingTabs = false;

  function tabsOn() {
    return strip !== undefined;
  }

  function onTabs(message) {
    const before = strip === undefined ? undefined : strip.active;
    strip = {
      tabs: Array.isArray(message.tabs) ? message.tabs : [],
      active: String(message.active || ""),
      open: Array.isArray(message.open) ? message.open : [],
    };
    if (before !== undefined && before !== strip.active) {
      leaveTab();
    }
    if (renaming !== undefined && !strip.tabs.some((tab) => tab.tab === renaming)) {
      renaming = undefined;
    }
    drawTabs();
    drawAll();
  }

  /** What belongs to the tab left in the page is reset: its menus, its lines, its place. */
  function leaveTab() {
    // Lot P4i: the enlarged image, and the place of the line of the images waiting.
    closeViewer();
    attachmentsDrawn = undefined;
    closeModeMenu(false);
    closeRoleMenu(false);
    closeMessageMenu(false);
    closeMentionMenu();
    showLocalError("");
    showPasteNote("");
    showingHistory = false;
    // A double click on a tab not shown selects it first: the box it opened stays.
    if (strip === undefined || renaming !== strip.active) {
      renaming = undefined;
    }
    tabEntered = true;
  }

  /** Sends the draft first, so that it stays with the tab it was typed in, then the message. */
  function tabAction(message) {
    sendDraft();
    post(message);
  }

  function finishRename(keep) {
    const key = renaming;
    if (key === undefined) {
      return;
    }
    renaming = undefined;
    const title = renameValue.replace(/\s+/g, " ").trim();
    const tab = strip === undefined ? undefined : strip.tabs.find((each) => each.tab === key);
    if (keep && tab !== undefined && title !== "" && title.length <= 80 && title !== tab.title) {
      post({ type: "retitleTab", tab: key, title: title });
    }
    drawTabs();
  }

  function startRename(tab) {
    renaming = tab.tab;
    renameValue = tab.title || "";
    drawTabs();
  }

  function focusTab(index) {
    const nodes = tabsView.children;
    const node = nodes[Math.max(0, Math.min(nodes.length - 1, index))];
    if (node && typeof node.focus === "function") {
      node.focus();
    }
  }

  function onTabKey(event, tab, index) {
    const count = strip.tabs.length;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusTab((index + 1) % count);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusTab((index - 1 + count) % count);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusTab(count - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (tab.tab !== strip.active) {
        tabAction({ type: "selectTab", tab: tab.tab });
      }
    } else if (event.key === "Delete") {
      event.preventDefault();
      tabAction({ type: "closeTab", tab: tab.tab });
    } else if (event.key === "F2") {
      event.preventDefault();
      startRename(tab);
    }
  }

  function tabNode(tab, index) {
    const active = tab.tab === strip.active;
    const node = el("div", "tab" + (active ? " active" : ""));
    node.setAttribute("role", "tab");
    node.setAttribute("aria-selected", active ? "true" : "false");
    node.setAttribute("tabindex", active ? "0" : "-1");
    node.setAttribute("data-tab", tab.tab);
    const name = tab.title || label("untitled");
    const status = el("span", "tab-status" + (tab.status ? " " + tab.status : ""));
    if (tab.status) {
      const key =
        tab.status === "working"
          ? "tabWorking"
          : tab.status === "waiting"
            ? "tabWaiting"
            : tab.status === "done"
              ? "tabDone"
              : tab.status === "line"
                ? "tabInLine"
                : "tabQueued";
      const words = typeof tab.note === "string" ? tab.note : label(key);
      status.title = words;
      status.setAttribute("aria-label", words);
    }
    node.append(status);
    if (renaming === tab.tab) {
      const field = el("input", "tab-rename");
      field.value = renameValue;
      field.maxLength = 80;
      field.setAttribute("aria-label", label("retitleTab"));
      field.addEventListener("input", function () {
        renameValue = field.value;
      });
      field.addEventListener("keydown", function (event) {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          finishRename(true);
        } else if (event.key === "Escape") {
          event.preventDefault();
          finishRename(false);
        }
      });
      field.addEventListener("blur", function () {
        // A strip drawn again takes the input away: that is not the user leaving it.
        if (!drawingTabs) {
          finishRename(true);
        }
      });
      node.append(field);
      if (typeof field.focus === "function") {
        field.focus();
      }
    } else {
      const text = el("span", "tab-name", name);
      text.title = name;
      text.addEventListener("dblclick", function () {
        startRename(tab);
      });
      node.append(text);
    }
    const close = el("button", "icon-button tab-close");
    setIcon(close, "reject", "closeTab");
    close.setAttribute("tabindex", "-1");
    close.addEventListener("click", function (event) {
      if (event && typeof event.stopPropagation === "function") {
        event.stopPropagation();
      }
      tabAction({ type: "closeTab", tab: tab.tab });
    });
    node.append(close);
    node.addEventListener("click", function () {
      if (renaming !== tab.tab && tab.tab !== strip.active) {
        tabAction({ type: "selectTab", tab: tab.tab });
      }
    });
    node.addEventListener("keydown", function (event) {
      onTabKey(event, tab, index);
    });
    return node;
  }

  function drawTabs() {
    if (!tabsOn()) {
      return;
    }
    titleView.classList.toggle("has-tabs", true);
    titleView.title = "";
    if (titleView.children.length !== 1 || titleView.children[0] !== tabsView) {
      titleView.replaceChildren(tabsView);
    }
    tabsView.setAttribute("aria-label", label("tabsTitle"));
    drawingTabs = true;
    tabsView.replaceChildren();
    let shown = undefined;
    strip.tabs.forEach(function (tab, index) {
      const node = tabNode(tab, index);
      if (tab.tab === strip.active) {
        shown = node;
      }
      tabsView.append(node);
    });
    drawingTabs = false;
    // The tab shown stays in sight in a narrow panel.
    if (shown && typeof shown.scrollIntoView === "function") {
      shown.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function drawTitle() {
    // Lot P4e: with tabs, the strip is the title.
    if (tabsOn()) {
      return;
    }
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

  /** Lot P7e: a text as the history's search compares it: no capital, no accent. */
  function folded(text) {
    return String(text).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }

  /** Lot P7e: shows the rows whose title holds every typed word, and says when there is none. */
  function filterHistory() {
    const words = folded(historySearch.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    historyRows.forEach(function (entry) {
      const kept = words.every(function (word) {
        return entry.title.indexOf(word) >= 0;
      });
      entry.row.hidden = !kept;
      shown += kept ? 1 : 0;
    });
    historyNone.hidden = shown > 0;
  }

  function drawHistory() {
    const searching = showingHistory && document.activeElement === historySearch;
    historyView.replaceChildren();
    historyRows = [];
    historyView.hidden = !showingHistory;
    if (!showingHistory) {
      historySearch.value = "";
      return;
    }
    const searchable = state.history.length >= HISTORY_SEARCH_FROM;
    if (searchable) {
      historySearch.placeholder = label("historySearch");
      historySearch.setAttribute("aria-label", label("historySearch"));
      historyNone.textContent = label("historyNone");
      historyView.append(historySearch, historyNone);
    } else {
      historySearch.value = "";
    }
    if (state.history.length === 0) {
      historyView.append(el("div", "empty", label("historyEmpty")));
    }
    for (const entry of state.history) {
      // Lot P4e: a conversation open in a tab is marked; with tabs, History works while one runs.
      const inTab = tabsOn() && strip.open.indexOf(entry.id) >= 0;
      const row = el(
        "div",
        "entry" + (entry.id === state.conversationId ? " current" : "") + (inTab ? " open" : ""),
      );
      const open = el("button", "entry-open");
      open.append(
        el("span", "entry-title", entry.title || label("untitled")),
        el("span", "entry-date", new Date(entry.updatedAt).toLocaleString()),
      );
      if (inTab) {
        const mark = el("span", "entry-tab-mark");
        mark.title = label("openInTab");
        mark.setAttribute("aria-label", label("openInTab"));
        open.append(mark);
      }
      open.disabled = busy() && !tabsOn();
      open.addEventListener("click", function () {
        showingHistory = false;
        if (tabsOn()) {
          tabAction({ type: "openConversation", id: entry.id });
        } else {
          post({ type: "openConversation", id: entry.id });
        }
      });
      const remove = el("button", "icon-button entry-delete");
      setIcon(remove, "delete", "delete");
      remove.disabled = busy() && !tabsOn();
      remove.addEventListener("click", function () {
        post({ type: "deleteConversation", id: entry.id });
      });
      // Lot P8i (D-104): the conversation as a Markdown file, saved where the user says.
      const exported = el("button", "entry-export", label("exportConversation"));
      exported.title = label("exportConversationTitle");
      exported.addEventListener("click", function () {
        post({ type: "exportConversation", id: entry.id });
      });
      row.append(open, exported, remove);
      historyView.append(row);
      historyRows.push({ row: row, title: folded(entry.title || label("untitled")) });
    }
    if (searchable) {
      filterHistory();
      // A redraw (an answer that comes in a tab) leaves the caret where the user types.
      if (searching) {
        historySearch.focus();
      }
    }
  }

  function drawModels() {
    modelSelect.replaceChildren();
    if (state.models.length === 0) {
      const option = el("option", undefined, label("noModel"));
      option.value = "";
      modelSelect.append(option);
    }
    // Lot P4a (D-064 (3)): the tested range in a group of its own at the top, each with the size
    // of the machine it is meant for; the other models after it, in a second group.
    const range = Array.isArray(state.range) ? state.range : [];
    const ranged = new Map(
      range.map(function (entry) {
        return [entry.id, entry];
      }),
    );
    const rangeGroup = ranged.size > 0 ? el("optgroup") : undefined;
    const otherGroup = ranged.size > 0 ? el("optgroup") : undefined;
    if (rangeGroup !== undefined && otherGroup !== undefined) {
      rangeGroup.label = label("rangeGroup");
      otherGroup.label = label("otherGroup");
      modelSelect.append(rangeGroup);
    }
    for (const model of state.models) {
      const entry = ranged.get(model);
      // The alias alone (owner, P4a human test): the group says the model was tested, and a
      // server offers only the range its machine can run, so the memory size would be noise.
      const option = el("option", undefined, model);
      option.value = model;
      option.selected = model === state.model;
      const parent =
        entry !== undefined ? rangeGroup : otherGroup !== undefined ? otherGroup : modelSelect;
      parent.append(option);
    }
    if (otherGroup !== undefined && otherGroup.children.length > 0) {
      modelSelect.append(otherGroup);
    }
    modelSelect.disabled = busy() || state.models.length === 0;
    modelSelect.title = label("model");
    modelSelect.setAttribute("aria-label", label("model"));
  }

  /** The phase and its seconds, inside the answer that is coming. */
  function drawPhase() {
    // Lot P5b: the running command's clock ticks with the phase's.
    drawCommandTime();
    drawBackgroundTime();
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
      // Lot P2r: the model's reasoning arrives and no text has yet.
      thinking: "thinking",
      answering: "answering",
      tool: "runningTool",
      approval: "awaitingDecision",
      summary: "summarising",
      // Lot P2r: a pause before the request goes again, with the seconds left.
      pause: "pausing",
    };
    const phase = PHASE_LABELS[state.phase] ? state.phase : "answering";
    phaseNode.hidden = false;
    // Lot P2s: with the display off the word stands alone, with no motion (`plain`).
    phaseNode.className = "phase " + phase + (progress() === "off" ? " plain" : "");
    const seconds =
      phase === "pause" && typeof state.until === "number"
        ? Math.max(0, Math.ceil((state.until - Date.now()) / 1000))
        : elapsed;
    // Lot P2s: while a tool runs the word says what it does, not only that something runs.
    // Lot P4f: while the request is with the server, its own sentence when it has one.
    const withServer = phase === "reading" || phase === "thinking" || phase === "answering";
    const word =
      phase === "tool" && typeof state.activity === "string" && state.activity !== ""
        ? state.activity
        : withServer && typeof state.server === "string" && state.server !== ""
          ? state.server
          : label(PHASE_LABELS[phase]);
    text.textContent = word + " (" + seconds + " " + label("seconds") + ")";
    announce(word);
  }

  /**
   * Lot P2s: screen readers hear the word when the phase changes, politely, never at every dot
   * or every second: the text of this live region changes only with the word.
   */
  function announce(word) {
    if (announced !== word) {
      announced = word;
      statusView.textContent = word;
    }
  }

  /**
   * Lot P8j (D-105): once, when an answer of the conversation shown ends, a screen reader hears
   * how: finished, its note (stopped, cut, at the step limit) or its failure's sentence. Nothing on
   * a tab change (the other conversation did not just end) nor while the work goes on.
   */
  function announceEnd(wasBusy, sameConversation) {
    if (!wasBusy || busy() || !sameConversation) {
      return;
    }
    const last = state.turns[state.turns.length - 1];
    if (!last || last.role !== "assistant") {
      return;
    }
    if (typeof last.failure === "string" && last.failure !== "") {
      announce(label("announceFailed") + " " + last.failure);
    } else if (NOTES[last.note]) {
      announce(label(NOTES[last.note]));
    } else {
      announce(label("announceFinished"));
    }
  }

  /** Lot P4d: images wait to go: a message of images alone can be sent, with no text. */
  function imagesWaiting() {
    return state !== undefined && Array.isArray(state.attachments) && state.attachments.length > 0;
  }

  function drawSendButton() {
    if (busy()) {
      setIcon(sendButton, "stop", "stop");
      sendButton.disabled = false;
    } else {
      setIcon(sendButton, "send", "send");
      sendButton.disabled = input.value.trim() === "" && !imagesWaiting();
    }
    sendButton.classList.toggle("stop", busy());
  }

  /** Lot P2t: the chip shows the mode with its icon; with the tools off it says why, no menu. */
  function drawModeChip() {
    const mode = currentMode();
    const off = modesOff();
    // Lot P4a: a level chosen (not Auto) shows after the mode's name.
    const effort = effortState();
    const chosen =
      effort !== undefined && effort.chosen
        ? paceName(effort, effort.chosen) || levelName(effort.chosen)
        : "";
    // The mode's word is part of the key: a state can come before the labels (after a reload,
    // seen in the P4a run), and the labels' message must then draw the word.
    const name = label(MODE_LABELS[mode]);
    if (
      modeChip.modeName !== mode ||
      modeChip.effortName !== chosen ||
      modeChip.nameText !== name
    ) {
      modeChip.replaceChildren(icon(mode), el("span", "mode-name", name));
      if (chosen !== "") {
        modeChip.append(el("span", "effort-name", chosen));
      }
      modeChip.modeName = mode;
      modeChip.effortName = chosen;
      modeChip.nameText = name;
    }
    const title = off ? state.toolsNote : label("modeChip");
    modeChip.title = title;
    modeChip.setAttribute(
      "aria-label",
      label(MODE_LABELS[mode]) +
        (chosen === "" ? "" : ". " + label("effortChip").replace("{level}", chosen)) +
        ". " +
        title,
    );
    modeChip.setAttribute("aria-disabled", off ? "true" : "false");
    modeChip.classList.toggle("off", off);
    if (off) {
      closeModeMenu(false);
    } else if (
      !modeMenu.hidden &&
      (modeMenu.shownMode !== mode || modeMenu.shownEffort !== effortKey())
    ) {
      // Redrawn only when the mode changed: a redraw while an answer streams keeps the focus.
      fillModeMenu();
    }
  }

  /** The menu's entries: an icon, the name, the line that says what the agent will do, a mark. */
  function fillModeMenu() {
    const mode = currentMode();
    const header = el("div", "mode-menu-header");
    header.append(
      el("span", "mode-menu-title", label("modesTitle")),
      el("span", "mode-menu-hint", label("modesHint")),
    );
    const items = MODES.map(function (name) {
      const item = el("button", "mode-item " + name + (name === mode ? " current" : ""));
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", name === mode ? "true" : "false");
      item.setAttribute("data-mode", name);
      const text = el("span", "mode-item-text");
      text.append(
        el("span", "mode-item-name", label(MODE_LABELS[name])),
        el("span", "mode-item-line", label(MODE_LABELS[name] + "Line")),
      );
      const check = el("span", "mode-item-check");
      if (name === mode) {
        check.append(icon("accept"));
      }
      item.append(icon(name), text, check);
      item.addEventListener("click", function () {
        chooseMode(name);
      });
      item.addEventListener("keydown", onMenuKey);
      return item;
    });
    modeMenu.replaceChildren(header);
    for (const item of items) {
      modeMenu.append(item);
    }
    const effort = effortRow();
    if (effort !== undefined) {
      modeMenu.append(effort);
    }
    modeMenu.shownMode = mode;
    modeMenu.shownEffort = effortKey();
    return items;
  }

  /** Lot P4a: the reasoning levels of the chosen model, when it offers two or more. */
  function effortState() {
    const effort = state !== undefined ? state.effort : undefined;
    return effort && Array.isArray(effort.levels) && effort.levels.length >= 2 ? effort : undefined;
  }

  /** What the Effort row shows, so that the menu is redrawn when it changes. */
  function effortKey() {
    const effort = effortState();
    return effort === undefined ? "" : effort.levels.join(",") + "|" + (effort.chosen || "");
  }

  /** A level word of the server, with a capital letter. */
  function levelName(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  /** Lot P4f: the card's least level is called Fast and its most Deep; "" for a level between. */
  function paceName(effort, word) {
    if (word === effort.levels[0]) {
      return label("effortFast");
    }
    return word === effort.levels[effort.levels.length - 1] ? label("effortDeep") : "";
  }

  /**
   * Lot P4a (D-064 (2)), as the reference: the Effort row under the modes, one choice per level of
   * the model's card from the least to the most, Auto first (the administrator's level, named when
   * the card says it); the choice is the conversation's.
   */
  function effortRow() {
    const effort = effortState();
    if (effort === undefined) {
      return undefined;
    }
    const row = el("div", "effort-row");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", label("effortTitle"));
    const header = el("div", "effort-header");
    header.append(
      el("span", "effort-title", label("effortTitle")),
      el("span", "effort-hint", label("effortHint")),
    );
    const levels = el("div", "effort-levels");
    const choices = [""].concat(effort.levels);
    for (const word of choices) {
      const current = word === "" ? !effort.chosen : effort.chosen === word;
      const pace = word === "" ? "" : paceName(effort, word);
      const text =
        word !== ""
          ? levelName(word)
          : typeof effort.default === "string"
            ? label("effortAutoDefault").replace("{level}", levelName(effort.default))
            : label("effortAuto");
      const item = el(
        "button",
        "effort-level" + (current ? " current" : ""),
        pace === "" ? text : undefined,
      );
      if (pace !== "") {
        // The server's own word stays, in small, beside Fast or Deep.
        item.append(el("span", "effort-pace", pace), el("span", "effort-word", word));
        item.setAttribute("aria-label", pace + " (" + word + ")");
      }
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", current ? "true" : "false");
      item.setAttribute("data-level", word);
      if (word === "") {
        item.title = label("effortAutoLine");
      }
      item.addEventListener("click", function () {
        chooseEffort(word);
      });
      item.addEventListener("keydown", onMenuKey);
      levels.append(item);
    }
    row.append(header, levels);
    return row;
  }

  function chooseEffort(word) {
    closeModeMenu(false);
    if (effortState() !== undefined) {
      post({ type: "selectEffort", level: word === "" ? null : word });
    }
    input.focus();
  }

  /** The menu's choices, the modes then the Effort row's levels, in their order. */
  function modeMenuItems() {
    const found = [];
    const walk = function (node) {
      Array.prototype.forEach.call(node.children || [], function (child) {
        if (child.getAttribute && child.getAttribute("role") === "menuitemradio") {
          found.push(child);
        } else {
          walk(child);
        }
      });
    };
    walk(modeMenu);
    return found;
  }

  function openModeMenu() {
    if (modesOff()) {
      return;
    }
    const items = fillModeMenu();
    modeMenu.hidden = false;
    modeChip.setAttribute("aria-expanded", "true");
    const current = items[MODES.indexOf(currentMode())];
    if (current && current.focus) {
      current.focus();
    }
  }

  function closeModeMenu(focusChip) {
    if (modeMenu.hidden) {
      return;
    }
    modeMenu.hidden = true;
    modeChip.setAttribute("aria-expanded", "false");
    if (focusChip && modeChip.focus) {
      modeChip.focus();
    }
  }

  function chooseMode(name) {
    closeModeMenu(false);
    if (!modesOff() && MODES.indexOf(name) >= 0) {
      post({ type: "selectMode", mode: name });
    }
    input.focus();
  }

  /** Arrows move between the entries, Escape closes the menu, Tab leaves it. */
  function onMenuKey(event) {
    const items = modeMenuItems();
    const at = items.indexOf(event.currentTarget || event.target);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : items.length - 1;
      const next = items[(Math.max(0, at) + step) % items.length];
      if (next && next.focus) {
        next.focus();
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeModeMenu(true);
    } else if (event.key === "Tab") {
      closeModeMenu(false);
    }
  }

  /** Lot P3: the roles the server publishes, and the open conversation's (none: `undefined`). */
  function roles() {
    return state !== undefined && Array.isArray(state.roles) ? state.roles : [];
  }

  function currentRole() {
    const id = state !== undefined ? state.role : undefined;
    return roles().find(function (role) {
      return role.id === id;
    });
  }

  /**
   * Lot P3: the chip names the role (the administrator's word, as text); hidden without roles,
   * inactive while an answer runs (the role of a running answer does not change).
   */
  function drawRoleChip() {
    const list = roles();
    roleChip.hidden = list.length === 0;
    if (list.length === 0) {
      closeRoleMenu(false);
      return;
    }
    const role = currentRole();
    const name = role ? role.name : label("roleNone");
    if (roleChip.roleName !== name) {
      roleChip.replaceChildren(el("span", "role-name", name));
      roleChip.roleName = name;
    }
    roleChip.classList.toggle("chosen", role !== undefined);
    roleChip.title = role ? role.name + ": " + role.description : label("roleChip");
    roleChip.setAttribute("aria-label", name + ". " + label("roleChip"));
    roleChip.setAttribute("aria-disabled", busy() ? "true" : "false");
    roleChip.classList.toggle("off", busy());
    if (busy()) {
      closeRoleMenu(false);
    } else if (!roleMenu.hidden && roleMenu.shownKey !== roleMenuKey()) {
      fillRoleMenu();
    }
  }

  /** What the open role menu shows, so that it is redrawn only when that changes. */
  function roleMenuKey() {
    const role = currentRole();
    return (
      (role ? role.id : "") +
      "|" +
      roles()
        .map(function (each) {
          return each.id + ":" + each.name + ":" + each.description + ":" + (each.model || "");
        })
        .join("|")
    );
  }

  function roleItem(id, name, line, detail, chosen) {
    const item = el("button", "role-item" + (chosen ? " current" : ""));
    item.setAttribute("role", "menuitemradio");
    item.setAttribute("aria-checked", chosen ? "true" : "false");
    item.setAttribute("data-role", id === null ? "" : id);
    const text = el("span", "role-item-text");
    text.append(el("span", "role-item-name", name), el("span", "role-item-line", line));
    if (detail) {
      text.append(el("span", "role-item-line role-item-model", detail));
    }
    const check = el("span", "role-item-check");
    if (chosen) {
      check.append(icon("accept"));
    }
    item.append(text, check);
    item.addEventListener("click", function () {
      chooseRole(id);
    });
    item.addEventListener("keydown", onRoleMenuKey);
    return item;
  }

  /** The menu: "No role", each role (name, description, its model), then the instructions' entry. */
  function fillRoleMenu() {
    const role = currentRole();
    const header = el("div", "role-menu-header");
    header.append(el("span", "role-menu-title", label("rolesTitle")));
    const items = [roleItem(null, label("roleNone"), label("roleNoneLine"), "", !role)];
    for (const each of roles()) {
      const detail = each.model ? label("roleModel").replace("{model}", each.model) : "";
      items.push(
        roleItem(
          each.id,
          each.name,
          each.description,
          detail,
          role !== undefined && role.id === each.id,
        ),
      );
    }
    roleMenu.replaceChildren(header);
    for (const item of items) {
      roleMenu.append(item);
    }
    if (role) {
      const show = el("button", "role-item role-show");
      show.setAttribute("role", "menuitem");
      show.append(el("span", "role-item-text", label("roleShow")));
      show.addEventListener("click", function () {
        closeRoleMenu(false);
        post({ type: "showRole" });
      });
      show.addEventListener("keydown", onRoleMenuKey);
      roleMenu.append(show);
    }
    roleMenu.shownKey = roleMenuKey();
    return items;
  }

  function roleMenuItems() {
    return Array.prototype.filter.call(roleMenu.children, function (child) {
      const kind = child.getAttribute && child.getAttribute("role");
      return kind === "menuitemradio" || kind === "menuitem";
    });
  }

  function openRoleMenu() {
    if (roles().length === 0 || busy()) {
      return;
    }
    closeModeMenu(false);
    // The catalogue may have changed on the server: it is read again, and the menu redrawn.
    post({ type: "refreshRoles" });
    const items = fillRoleMenu();
    roleMenu.hidden = false;
    roleChip.setAttribute("aria-expanded", "true");
    const role = currentRole();
    const current = items.find(function (item) {
      return item.getAttribute("data-role") === (role ? role.id : "");
    });
    if (current && current.focus) {
      current.focus();
    }
  }

  function closeRoleMenu(focusChip) {
    if (roleMenu.hidden) {
      return;
    }
    roleMenu.hidden = true;
    roleChip.setAttribute("aria-expanded", "false");
    if (focusChip && roleChip.focus) {
      roleChip.focus();
    }
  }

  function chooseRole(id) {
    closeRoleMenu(false);
    if (!busy()) {
      post({ type: "selectRole", role: id });
    }
    input.focus();
  }

  /** As the mode menu: arrows move, Escape closes, Tab leaves. */
  function onRoleMenuKey(event) {
    const items = roleMenuItems();
    const at = items.indexOf(event.currentTarget || event.target);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : items.length - 1;
      const next = items[(Math.max(0, at) + step) % items.length];
      if (next && next.focus) {
        next.focus();
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeRoleMenu(true);
    } else if (event.key === "Tab") {
      closeRoleMenu(false);
    }
  }

  function drawControls() {
    drawSendButton();
    drawModeChip();
    drawRoleChip();
    drawDictation();
    setIcon(attachButton, "attach", state.vision ? "attach" : "attachNeedsVision");
    // Greyed out and inactive, but not `disabled`: the editor shows no tooltip on a disabled
    // button, and this one must say why it cannot be used (seen in the P2a run, lesson 34).
    attachButton.setAttribute("aria-disabled", state.vision ? "false" : "true");
    setIcon(newButton, "new", "newConversation");
    // Lot P4e: with tabs, New and History work while the tab shown runs (they open other tabs).
    newButton.disabled = busy() && !tabsOn();
    setIcon(
      historyButton,
      showingHistory ? "back" : "history",
      showingHistory ? "back" : "history",
    );
    historyButton.disabled = busy() && !showingHistory && !tabsOn();
    // Lot P4d: while the agent works, what is typed is queued (the reference's placeholder).
    const placeholder = busy() ? label("queuePlaceholder") : label("placeholder");
    input.placeholder = placeholder;
    input.setAttribute("aria-label", placeholder);
    notice.textContent = state.notice || "";
    notice.hidden = !state.notice;
    toolsNote.textContent = state.toolsNote || "";
    toolsNote.hidden = !state.toolsNote;
    memoryNote.textContent = state.memoryNote || "";
    memoryNote.hidden = !state.memoryNote;
    const fill = Number.isFinite(state.contextFill)
      ? Math.max(0, Math.round(state.contextFill))
      : undefined;
    fillView.textContent = fill === undefined ? "" : fill + " %";
    fillView.hidden = fill === undefined;
    fillView.title = label("contextFill");
    fillView.classList.toggle("high", fill !== undefined && fill >= 80);
    // Lot P7g: the clocks of the commands in the background tick while one runs.
    const ticking = busy() || backgroundClocks.length > 0;
    if (ticking && ticker === undefined) {
      ticker = setInterval(drawPhase, 1000);
    } else if (!ticking && ticker !== undefined) {
      clearInterval(ticker);
      ticker = undefined;
    }
    drawPhase();
  }

  /**
   * Lot P4d (D-068): the messages typed while the agent works, oldest first, each with Edit (back
   * into the composer), Remove and Send now (the reference's three actions).
   */
  function drawQueue() {
    const queue = Array.isArray(state.queue) ? state.queue : [];
    queueView.replaceChildren();
    queueView.hidden = queue.length === 0;
    queueView.title = label("queueTitle");
    queue.forEach(function (text, index) {
      const item = el("div", "queued");
      item.setAttribute("role", "listitem");
      item.append(el("div", "queued-text", String(text)));
      const actions = el("div", "queued-actions");
      const edit = el("button", "queued-action queued-edit", label("queueEdit"));
      edit.addEventListener("click", function () {
        post({ type: "queueEdit", index: index });
      });
      const remove = el("button", "queued-action queued-remove", label("queueRemove"));
      remove.addEventListener("click", function () {
        post({ type: "queueRemove", index: index });
      });
      actions.append(edit, remove);
      // Send now concerns the whole queue: it is offered once, on the newest message.
      if (index === queue.length - 1) {
        const now = el("button", "queued-action queued-now", label("queueSendNow"));
        now.addEventListener("click", function () {
          post({ type: "queueSendNow" });
        });
        actions.append(now);
      }
      item.append(actions);
      queueView.append(item);
    });
  }

  /**
   * Lot P7g (D-091): the line above the message box: each command of the window that runs in the
   * background, its number, its text, how long it has run, with Show (its terminal) and Stop.
   */
  function drawBackground() {
    const rows = state && Array.isArray(state.background) ? state.background : [];
    backgroundView.replaceChildren();
    backgroundClocks = [];
    backgroundView.hidden = rows.length === 0;
    if (rows.length === 0) {
      return;
    }
    backgroundView.setAttribute("aria-label", label("backgroundTitle"));
    backgroundView.append(el("div", "background-title", label("backgroundTitle")));
    for (const row of rows) {
      const item = el("div", "background-row" + (row.other === true ? " other" : ""));
      item.setAttribute("role", "listitem");
      item.append(el("span", "background-number", String(row.number)));
      const text = el("span", "background-text", String(row.text));
      text.title = String(row.text);
      item.append(text);
      if (row.other === true) {
        item.append(el("span", "background-other", label("backgroundOther")));
      }
      const clock = el("span", "background-clock");
      if (typeof row.since === "number") {
        backgroundClocks.push({ node: clock, since: row.since });
      }
      item.append(clock);
      const number = row.number;
      const show = el("button", "background-action background-show", label("backgroundShow"));
      show.addEventListener("click", function () {
        post({ type: "backgroundShow", number: number });
      });
      const stop = el("button", "background-action background-stop", label("backgroundStop"));
      stop.addEventListener("click", function (event) {
        if (event && event.detail > 1) {
          return;
        }
        post({ type: "backgroundStop", number: number });
      });
      item.append(show, stop);
      backgroundView.append(item);
    }
    drawBackgroundTime();
  }

  /** Lot P7g: how long each command in the background has run. */
  function drawBackgroundTime() {
    for (const each of backgroundClocks) {
      each.node.textContent = stepTime(Math.max(0, Date.now() - each.since));
    }
  }

  /** Lot P4d: the line that held the message in the composer, and Send anyway. */
  function drawHeld() {
    heldView.replaceChildren();
    const held = typeof state.held === "string" ? state.held : "";
    heldView.hidden = held === "";
    if (held === "") {
      return;
    }
    heldView.append(el("span", "held-text", held));
    const anyway = el("button", "held-anyway", label("sendAnyway"));
    anyway.addEventListener("click", function () {
      submit(true);
    });
    heldView.append(anyway);
  }

  function drawAll() {
    if (state === undefined) {
      return;
    }
    const follow = nearBottom() || busy();
    drawModels();
    drawHistory();
    drawTurns();
    drawQueue();
    drawBackground();
    drawHeld();
    drawCommands();
    drawFiles();
    drawContext();
    drawMentions();
    drawAttachments();
    drawTitle();
    drawControls();
    // Again, once everything under the conversation has its final size.
    if (follow) {
      scrollToEnd();
    }
  }

  function onState(next) {
    // Lot P8j (D-105): the end of an answer is said only for the conversation that was shown (a
    // new one gets its id when first saved).
    const before = state;
    const wasBusy = busy();
    const sameConversation =
      before !== undefined &&
      !tabEntered &&
      (before.conversationId === undefined || before.conversationId === next.conversationId);
    state = next;
    pruneImages();
    if (typeof next.draft === "string") {
      input.value = next.draft;
      fitInput();
    }
    drawAll();
    syncViewer();
    announceEnd(wasBusy, sameConversation);
    // Lot P4e: a tab just entered is shown from its end.
    if (tabEntered) {
      tabEntered = false;
      atEnd = true;
      scrollToEnd();
    }
  }

  function onAnswer(message) {
    if (state === undefined) {
      return;
    }
    const wasBusy = busy();
    state.turns[message.index] = message.turn;
    // Lot P4f: the server's sentence was for the phase that has just ended.
    if (state.phase !== message.phase) {
      delete state.server;
    }
    state.phase = message.phase;
    const follow = nearBottom();
    // Lot P5b: only the last answer holds an open card, and it is drawn again here.
    if (message.index === state.turns.length - 1) {
      liveCommand = undefined;
    }
    // Lot P8j (D-105): the keyboard keeps its place when the answer it is in is drawn again.
    const keyboardPlace = focusPlace();
    const node = turnNode(message.turn, message.index);
    const old = turnNodes[message.index];
    if (old) {
      old.replaceWith(node);
      turnNodes[message.index] = node;
      restoreFocus(keyboardPlace);
      showNewestOutput();
    } else {
      drawTurns();
    }
    drawControls();
    announceEnd(wasBusy, true);
    // After the controls: the phase line gets its text there, and the lines below their size.
    if (follow) {
      scrollToEnd();
    }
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

  /**
   * The send button and Enter: sends the draft (Lot P4d: images alone may go with no text; `force`
   * is Send anyway, past the size check). While the agent works the button stops it.
   */
  function submit(force) {
    if (busy()) {
      post({ type: "stop" });
      return;
    }
    const text = input.value;
    const imagesOnly = text.trim() === "" && imagesWaiting();
    if (text.trim() === "" && !imagesOnly) {
      return;
    }
    if (maxChars > 0 && text.length > maxChars) {
      showLocalError(tooLongSentence);
      return;
    }
    showLocalError("");
    showPasteNote("");
    closeMentionMenu();
    const message = { type: "send", text: imagesOnly ? "" : text };
    if (imagesOnly) {
      message.images = true;
    }
    if (force === true) {
      message.force = true;
    }
    post(message);
    input.value = "";
    fitInput();
    sendDraft();
  }

  /**
   * Lot P4d (D-068): Enter while the agent works queues the draft; the extension sends it when the
   * agent can take it. Screen readers hear that it is queued.
   */
  function queueDraft() {
    const text = input.value;
    if (text.trim() === "") {
      return false;
    }
    if (maxChars > 0 && text.length > maxChars) {
      showLocalError(tooLongSentence);
      return false;
    }
    showLocalError("");
    showPasteNote("");
    closeMentionMenu();
    post({ type: "queue", text: text });
    input.value = "";
    fitInput();
    sendDraft();
    statusView.textContent = label("messageQueued");
    announced = "";
    return true;
  }

  sendButton.addEventListener("click", function () {
    submit(false);
  });
  input.addEventListener("keydown", function (event) {
    // Lot P2f: while the @ menu is open it takes the arrows, Enter, Tab and Escape: Enter never sends.
    if (mentionMenuOpen() && !event.isComposing && onMentionKey(event)) {
      return;
    }
    // Lot P2g: Backspace in an empty input removes the pill, as its X does.
    if (
      event.key === "Backspace" &&
      !event.isComposing &&
      input.value === "" &&
      state !== undefined &&
      state.editorContext
    ) {
      event.preventDefault();
      post({ type: "detachContext", what: state.editorContext.kind });
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!busy()) {
        submit(false);
      } else if (event.ctrlKey || event.metaKey) {
        // Lot P4d, the reference's Send now: what is typed joins the queue, and the queue goes now.
        // Nothing waiting and nothing typed: nothing to send, so the answer is not stopped.
        const queued = queueDraft();
        if (queued || (Array.isArray(state.queue) && state.queue.length > 0)) {
          post({ type: "queueSendNow" });
        }
      } else {
        queueDraft();
      }
    } else if (
      event.key === "Escape" &&
      !event.isComposing &&
      busy() &&
      state.escapeStops !== false &&
      modeMenu.hidden &&
      roleMenu.hidden
    ) {
      // Lot P4d: Escape stops the answer, as the reference (its setting can turn it off); the
      // messages queued meanwhile then go.
      event.preventDefault();
      post({ type: "stop" });
    } else if (event.key === "Tab" && event.shiftKey && !event.isComposing && !modesOff()) {
      // Lot P2t: Shift+Tab goes to the next mode, as the menu's header says.
      event.preventDefault();
      const mode = currentMode();
      post({ type: "selectMode", mode: MODES[(MODES.indexOf(mode) + 1) % MODES.length] });
    }
  });
  roleChip.addEventListener("click", function () {
    if (roleMenu.hidden) {
      openRoleMenu();
    } else {
      closeRoleMenu(true);
    }
  });
  roleChip.addEventListener("keydown", function (event) {
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && roleMenu.hidden) {
      event.preventDefault();
      openRoleMenu();
    } else if (event.key === "Escape") {
      closeRoleMenu(true);
    }
  });
  modeChip.addEventListener("click", function () {
    if (modeMenu.hidden) {
      closeRoleMenu(false);
      openModeMenu();
    } else {
      closeModeMenu(true);
    }
  });
  modeChip.addEventListener("keydown", function (event) {
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && modeMenu.hidden) {
      event.preventDefault();
      openModeMenu();
    } else if (event.key === "Escape") {
      closeModeMenu(true);
    }
  });
  // A click outside the menu and its chip closes the menu.
  window.addEventListener("click", function (event) {
    const target = event && event.target;
    if (
      !modeMenu.hidden &&
      typeof modeMenu.contains === "function" &&
      !modeMenu.contains(target) &&
      !modeChip.contains(target)
    ) {
      closeModeMenu(false);
    }
    // Lot P3: the same for the role menu.
    if (
      !roleMenu.hidden &&
      typeof roleMenu.contains === "function" &&
      !roleMenu.contains(target) &&
      !roleChip.contains(target)
    ) {
      closeRoleMenu(false);
    }
    // Lot P2k: and a click outside an open message's menu and its button closes that menu.
    const owner = openMenu >= 0 ? turnNodes[openMenu] : undefined;
    if (owner && typeof owner.contains === "function" && !owner.contains(target)) {
      closeMessageMenu(false);
    }
  });
  input.addEventListener("input", function () {
    showLocalError("");
    // Lot P4d: the paste's note stays only until the next change typed (Lot P6b: the dictation's too).
    showPasteNote("");
    if (!dictating() && dictation.note) {
      dictation = { phase: "off" };
      drawDictation();
    }
    fitInput();
    if (state !== undefined) {
      drawSendButton();
    }
    clearTimeout(draftTimer);
    draftTimer = setTimeout(sendDraft, DRAFT_DELAY_MS);
    updateMenu();
  });
  // Lot P2f: moving the caret (arrows, a click) can enter or leave an @ word.
  input.addEventListener("keyup", function (event) {
    if (
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      updateMenu();
    }
  });
  input.addEventListener("click", updateMenu);
  input.addEventListener("blur", closeMentionMenu);
  input.addEventListener("paste", onPaste);
  attachButton.addEventListener("click", function () {
    if (state !== undefined && state.vision) {
      showLocalError("");
      post({ type: "pickImage" });
    }
  });
  composer.addEventListener("click", function (event) {
    if (event.target === composer || event.target === toolbar || event.target === spacer) {
      input.focus();
    }
  });
  newButton.addEventListener("click", function () {
    showingHistory = false;
    if (tabsOn()) {
      tabAction({ type: "newConversation" });
    } else {
      post({ type: "newConversation" });
    }
  });
  historyButton.addEventListener("click", function () {
    showingHistory = !showingHistory;
    drawAll();
  });
  historySearch.addEventListener("input", filterHistory);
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
      maxImageBytes = Number(message.maxImageBytes) || 0;
      tooLongSentence = String(message.tooLong || "");
      attachmentsDrawn = undefined;
      // Lot P8j (D-105): the conversation is a region a screen reader can name and jump to.
      turnsView.setAttribute("role", "region");
      turnsView.setAttribute("aria-label", label("turnsLabel"));
      drawTabs();
      drawAll();
    } else if (message.type === "tabs") {
      // Lot P4e (D-069): the conversation tabs.
      onTabs(message);
    } else if (message.type === "state") {
      onState(message.state);
    } else if (message.type === "answer") {
      onAnswer(message);
    } else if (message.type === "commandOutput") {
      onCommandOutput(message);
    } else if (message.type === "images") {
      onImages(message.images);
    } else if (message.type === "mentionResults") {
      onMentionResults(message);
    } else if (message.type === "insert") {
      onInsert(message);
    } else if (message.type === "dictation") {
      onDictation(message.dictation);
    } else if (message.type === "dictated") {
      onDictated(message.text);
    } else if (message.type === "readAloud") {
      onReadAloud(message.readAloud);
    } else if (message.type === "focus") {
      // Lot P4d: Focus Input (Lot P4i: an enlarged image closes first, it keeps the composer closed).
      closeViewer();
      focusComposer();
    } else if (message.type === "focusAnswer") {
      // Lot P8j (D-105): Go to the Last Answer.
      closeViewer();
      focusLastAnswer();
    }
  });

  /**
   * Lot P8j (D-105): the heading of the conversation's last answer takes the focus, the answer is
   * brought into view; with no answer yet, the composer takes it.
   */
  function focusLastAnswer() {
    for (let index = turnNodes.length - 1; index >= 0; index--) {
      const node = turnNodes[index];
      if (node && node.className.split(" ").includes("assistant")) {
        const heading = elementsOf(node).find(function (element) {
          return element.className === "turn-heading";
        });
        if (heading !== undefined) {
          // Only the list of messages scrolls: the page itself never moves (the morning's human
          // test of P8j: the browser's scroll into view moved the whole page and cut its top bar).
          if (typeof node.getBoundingClientRect === "function") {
            turnsView.scrollTop +=
              node.getBoundingClientRect().top - turnsView.getBoundingClientRect().top;
          }
          composerWanted = 0;
          headingWanted = Date.now() + COMPOSER_FOCUS_MS;
          wantedHeading = heading;
          heading.focus({ preventScroll: true });
          return;
        }
      }
    }
    focusComposer();
  }

  showLocalError("");
  notice.hidden = true;
  attachmentsView.hidden = true;
  mentionsView.hidden = true;
  contextView.hidden = true;
  dropOverlay.hidden = true;
  toolsNote.hidden = true;
  memoryNote.hidden = true;
  historyView.hidden = true;
  post({ type: "ready" });
})();
