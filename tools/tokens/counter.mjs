// The token counter, on its own so any tool can import it without pulling in the surface list.
// o200k_base is the published encoding of OpenAI's GPT-4o family, run offline. See README.md for what that does and does not tell you.
import { encode } from "gpt-tokenizer/encoding/o200k_base";
export const COUNTER = "o200k_base (gpt-tokenizer 4.1.2)";
export const tokens = (text) => encode(String(text)).length;
