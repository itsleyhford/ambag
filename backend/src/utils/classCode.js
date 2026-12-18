// backend/src/utils/classCode.js
// Makes random 8-character class join codes, e.g. "K7PQ2MXA".
// crypto.randomInt is a secure random source, so codes can't be guessed from
// earlier ones. Letters and digits that look alike (0/O, 1/I/L) are left out
// so students don't mistype the code their teacher wrote on the board.
import { randomInt } from "node:crypto";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CLASS_CODE_LENGTH = 8;

export function makeClassCode() {
  let code = "";
  for (let i = 0; i < CLASS_CODE_LENGTH; i += 1) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}
