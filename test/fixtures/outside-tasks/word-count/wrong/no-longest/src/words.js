/** Writes a text in capitals, with an exclamation mark. */
function shout(text) {
  return `${String(text).toUpperCase()}!`;
}

function countWords(text) {
  return String(text).split(/\s+/).filter(Boolean).length;
}

module.exports = { shout, countWords };
