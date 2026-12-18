// ─── Display-name filter ────────────────────────────────────────────────────────
//
// Free of React and react-native imports so it runs under plain Node
// (see nameFilter.test.ts).
//
// Matches WHOLE WORDS only. The previous version stripped everything but
// letters and then looked for each term anywhere in the result, so "ass" matched
// Hassan, Yassir and Nasser, "dik" matched Sadik and Siddik, and the name step's
// Next button stayed disabled for some of the most common Muslim names there are.

const BLOCKED_TERMS = new Set([
  'fuck', 'fucker', 'fucking', 'fuk', 'f\u00fck',
  'shit', 'shyt', 'sht',
  'ass', 'asshole', 'arse',
  'bitch', 'b1tch',
  'cunt', 'cnt',
  'dick', 'dik', 'd1ck',
  'cock', 'c0ck',
  'pussy', 'puss',
  'bastard',
  'slut', 'sl\u00fct',
  'whore', 'wh0re',
  'nigger', 'nigga', 'n1gger', 'nigg',
  'faggot', 'fag', 'f\u00e4g',
  'retard', 'ret\u00e4rd',
  'kike', 'spic', 'chink', 'gook', 'wetback', 'cracker',
  'prick', 'twat', 'wanker', 'tosser',
  'penis', 'vagina', 'dildo', 'anal',
]);

/** True when any whole word of `text` is a blocked term. */
export function containsProfanity(text: string): boolean {
  // Apostrophes sit inside transliterated names (Sa'dik, Mu'adh, O'Brien), so
  // they join rather than split. Everything else that is not a letter or digit
  // in any script is a word break, which lets names in Arabic, Urdu or accented
  // Latin pass through as single words.
  const words = text
    .toLowerCase()
    .replace(/['\u2018\u2019\u02bb\u02bc\u02be\u02bf`]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return words.some(word => BLOCKED_TERMS.has(word));
}
