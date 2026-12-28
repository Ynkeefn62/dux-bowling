/* words.js: small helpers for sentences. Someone who hasn't typed a name is called You, and "You drives" won't do. */

/** "Gus", "Gus and Dot", "Gus, Dot and Earl" */
export const and = (a) => (a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
/** "1 stop", "4 stops" */
export const some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const YOU = { is: 'are', has: 'have', was: 'were', passes: 'pass', misses: 'miss', fixes: 'fix', empties: 'empty', does: 'do', goes: 'go' };
/** says('Gus', 'drives') is "Gus drives"; says('You', 'drives') is "You drive". */
export const says = (name, verb) => `${name} ${name !== 'You' ? verb : YOU[verb] || verb.replace(/s$/, '')}`;
/** The same person further on in a sentence: "Gus pays you". */
export const whom = (name) => (name === 'You' ? 'you' : name), whose = (name) => (name === 'You' ? 'your' : `${name}'s`);
