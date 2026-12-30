/** Writes a text in capitals, with an exclamation mark. */
function shout(text) {
  return `${String(text).toUpperCase()}!`;
}

module.exports = { shout };
