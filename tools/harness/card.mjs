// A shareable card (1200x630 SVG) drawn from one result. Pure: result in, SVG text out. No number is typed here.
// Chart rules followed: one axis starting at zero, bars with direct labels, two series named in a legend and by position,
// colour never the only carrier (every bar is labelled in words), text in ink colours rather than series colours.
const INK = "#191919", SOFT = "#666666", LINE = "#e3e3e3", SURFACE = "#ffffff", PAGE = "#f9f9f9";
const SERIES = ["#257de0", "#f47230", "#00b894"]; // categorical slots 1 to 3 of the default validated palette, in fixed order
const GOOD = "#0aac23", BAD = "#dc3c3d";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Break text into lines of at most n characters at word boundaries, keeping at most `max` lines.
function wrap(text, n, max) {
  const lines = [""];
  for (const word of String(text).split(/\s+/)) {
    if ((lines.at(-1) + " " + word).trim().length <= n) lines[lines.length - 1] = (lines.at(-1) + " " + word).trim();
    else lines.push(word);
  }
  if (lines.length > max) { lines.length = max; lines[max - 1] = `${lines[max - 1].slice(0, n - 1)}…`; }
  return lines;
}
const text = (lines, x, y, step, attrs) => lines.map((l, i) => `<text x="${x}" y="${y + i * step}" ${attrs}>${esc(l)}</text>`).join("");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// groups: [{ label, bars: [{ name, value }] }]. All bars share one scale so heights compare across groups.
function bars(groups, x, y, w, h, unit) {
  const max = Math.max(1, ...groups.flatMap((g) => g.bars.map((b) => b.value)));
  const gw = w / groups.length, out = [`<line x1="${x}" y1="${y + h}" x2="${x + w}" y2="${y + h}" stroke="${LINE}" stroke-width="2"/>`];
  groups.forEach((g, i) => {
    const n = g.bars.length, bw = Math.min(96, (gw - 48) / n - 8), left = x + i * gw + (gw - n * (bw + 8) + 8) / 2;
    g.bars.forEach((b, k) => {
      const bh = Math.max(2, (b.value / max) * (h - 44)), bx = left + k * (bw + 8), by = y + h - bh;
      out.push(`<path d="M${bx},${y + h}V${by + 4}a4,4 0 0 1 4,-4H${bx + bw - 4}a4,4 0 0 1 4,4V${y + h}Z" fill="${SERIES[k % SERIES.length]}"/>`);
      out.push(`<text x="${bx + bw / 2}" y="${by - 10}" text-anchor="middle" font-size="24" font-weight="700" fill="${INK}">${b.value}</text>`);
    });
    out.push(`<text x="${x + i * gw + gw / 2}" y="${y + h + 34}" text-anchor="middle" font-size="22" fill="${SOFT}">${esc(g.label)}</text>`);
  });
  out.push(`<text x="${x}" y="${y - 6}" font-size="18" fill="${SOFT}">${esc(unit)}</text>`);
  return out.join("");
}
const legend = (names, x, y) => names.map((n, k) => `<rect x="${x + k * 250}" y="${y - 16}" width="18" height="18" rx="4" fill="${SERIES[k]}"/><text x="${x + k * 250 + 26}" y="${y}" font-size="20" fill="${INK}">${esc(n)}</text>`).join("");

// card: { title, subtitle, passed, problems, headline, groups, series, unit, footer }
export function card(c) {
  const status = c.passed ? ["PASS", GOOD] : [`FAIL (${c.problems})`, BAD];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" role="img" aria-label="${esc(c.title)}: ${esc(c.headline)}">
<rect width="1200" height="630" fill="${PAGE}"/><rect x="24" y="24" width="1152" height="582" rx="20" fill="${SURFACE}" stroke="${LINE}" stroke-width="2"/>
<text x="64" y="84" font-size="22" font-weight="700" fill="${SOFT}">${esc(c.subtitle)}</text>
<rect x="${1136 - status[0].length * 15 - 28}" y="56" width="${status[0].length * 15 + 28}" height="40" rx="20" fill="none" stroke="${status[1]}" stroke-width="3"/>
<text x="${1136 - (status[0].length * 15 + 28) / 2}" y="84" text-anchor="middle" font-size="22" font-weight="700" fill="${INK}">${status[0]}</text>
${text(wrap(cap(c.title), 50, 2), 64, 136, 40, `font-size="34" font-weight="800" fill="${INK}"`)}
${text(wrap(c.headline, 86, 1), 64, 222, 30, `font-size="24" fill="${INK}"`)}
${legend(c.series, 64, 266)}
${bars(c.groups, 64, 316, 1072, 186, c.unit)}
${text(wrap(c.footer, 150, 2), 64, 572, 20, `font-size="15" fill="${SOFT}"`)}
</svg>
`;
}
