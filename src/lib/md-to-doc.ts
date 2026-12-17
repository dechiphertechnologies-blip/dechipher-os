/* Converts the Work Tool's Markdown into a Word-compatible document (HTML saved as .doc),
   so staff can open a saved draft in Word or Google Docs with headings, lists and tables intact.
   Everything is escaped; only the tags produced here are emitted. */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");

export function markdownToHtml(md: string) {
  const out: string[] = [];
  const lines = md.replace(/\r/g, "").split("\n");
  let list: "ul" | "ol" | null = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const isRow = (l?: string) => !!l && /^\s*\|.*\|\s*$/.test(l);
    if (isRow(line) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")) {
      close();
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      out.push("<table><thead><tr>" + cells(line).map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>");
      i += 2;
      while (i < lines.length && isRow(lines[i])) { out.push("<tr>" + cells(lines[i]).map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>"); i++; }
      i--; out.push("</tbody></table>"); continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)/), b = line.match(/^\s*[-*•]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (b || n) { const want = b ? "ul" : "ol"; if (list !== want) { close(); out.push(`<${want}>`); list = want; } out.push(`<li>${inline((b ?? n)![1])}</li>`); continue; }
    close();
    if (h) out.push(`<h${Math.min(4, h[1].length + 0)}>${inline(h[2])}</h${Math.min(4, h[1].length)}>`);
    else if (/^-{3,}$/.test(line.trim())) out.push("<hr>");
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  close();
  return out.join("\n");
}

export function markdownToWordDoc(title: string, md: string, footer: string) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.45;color:#1d2433}h1{font-size:18pt;color:#213479}h2{font-size:14pt;color:#213479}h3,h4{font-size:12pt;color:#213479}
table{border-collapse:collapse;width:100%;margin:6pt 0}th,td{border:1px solid #c9cfdb;padding:4pt 6pt;text-align:left;vertical-align:top}th{background:#eef1f7}code{font-family:Consolas,monospace}.foot{color:#6b7280;font-size:9pt;margin-top:18pt}</style></head>
<body><h1>${esc(title)}</h1>
${markdownToHtml(md)}
<p class="foot">${esc(footer)}</p></body></html>`;
}
