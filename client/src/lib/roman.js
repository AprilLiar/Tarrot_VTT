// A whole number from 1 up as a Roman numeral (I, II, ... XL), for numbering cards like the pages of a book; 0 or less is ''.
const PAIRS = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];
export function roman(n) {
  let left = Math.floor(n);
  let out = '';
  for (const [v, s] of PAIRS) {
    while (left >= v) {
      out += s;
      left -= v;
    }
  }
  return out;
}
