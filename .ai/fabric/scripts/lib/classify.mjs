// MCPL. Decide whether a path is governed: a file that changes how the AI behaves from now on.
// Kinds: rule (standing instructions), memory (what the AI keeps about you), constraint (permissions,
// hooks, policy), fabric (this tool's own switches). Everything else is ordinary and is never gated.
const RULES = [
  ["fabric", /(^|\/)\.ai\/state\/fabric\/mode\.json$/],
  ["fabric", /(^|\/)\.ai\/fabric\/(hooks|scripts|\.claude-plugin)\//],
  ["memory", /(^|\/)MEMORY\.md$/i],
  ["memory", /(^|\/)\.claude\/(.*\/)?memory\//],
  ["memory", /(^|\/)memory-bank\//],
  ["rule", /(^|\/)(CLAUDE|CLAUDE\.local|AGENTS|GEMINI)\.md$/],
  ["rule", /(^|\/)\.claude\/rules\//],
  ["rule", /(^|\/)\.cursor\/rules\//],
  ["rule", /(^|\/)\.cursorrules$/],
  ["rule", /(^|\/)\.github\/copilot-instructions\.md$/],
  ["rule", /(^|\/)\.claude\/(skills|agents|commands|output-styles)\//],
  ["constraint", /(^|\/)\.claude\/settings(\.local)?\.json$/],
  ["constraint", /(^|\/)\.mcp\.json$/],
  ["constraint", /(^|\/)hooks\/hooks\.json$/],
  ["constraint", /\.policy\.json$/],
  ["constraint", /\.guard\.json$/],
];
export const WORDS = { rule: "a standing rule for the AI", memory: "something the AI will remember", constraint: "a permission or constraint", fabric: "this approval tool's own switches" };

export function classify(path) {
  if (!path) return null;
  const p = String(path).replace(/\\/g, "/");
  for (const [kind, re] of RULES) if (re.test(p)) return kind;
  return null;
}

// A shell command is gated when it names a governed file and could change it. This is a heuristic:
// it can ask when nothing would change, and a command built to hide the name gets past it.
const NAMES = /(CLAUDE(\.local)?\.md|AGENTS\.md|GEMINI\.md|MEMORY\.md|\.cursorrules|copilot-instructions\.md|\.claude\/(rules|memory|skills|agents|commands|settings)|\.mcp\.json|hooks\.json|\.policy\.json|\.guard\.json|\.ai\/state\/fabric|\.ai\/fabric\/)/;
const CHANGES = /(>|\btee\b|\bsed\s+(-[a-zA-Z]*i|--in-place)|\b(rm|mv|cp|touch|chmod|truncate|dd|install|ln)\b|\bgit\s+(checkout|restore|apply|stash|reset)\b|\b(python3?|node|perl|ruby)\b)/;
export function classifyCommand(command) {
  const c = String(command ?? "");
  if (/fabric\.mjs["']?\s+full-access/.test(c)) return "fabric";
  if (!NAMES.test(c) || !CHANGES.test(c)) return null;
  return /\.ai\/(state\/fabric|fabric\/)/.test(c) ? "fabric" : /memory|MEMORY/.test(c) ? "memory" : /settings|\.mcp\.json|hooks\.json|policy|guard/.test(c) ? "constraint" : "rule";
}
