/** Writes a text in capitals, with an exclamation mark. */
function shout(text) {
  return `${String(text).toUpperCase()}!`;
}

/** The words of a text: runs of characters between white space. */
function wordsOf(text) {
  return String(text).split(/\s+/).filter(Boolean);
}

function countWords(text) {
  return wordsOf(text).length;
}

function longestWord(text) {
  return wordsOf(text).reduce((best, word) => (word.length > best.length ? word : best), "");
}

module.exports = { shout, countWords, longestWord };
