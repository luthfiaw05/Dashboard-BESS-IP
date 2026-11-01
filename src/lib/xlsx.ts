// Minimal read-only .xlsx reader: an .xlsx file is a ZIP of XML parts. Reads one sheet's cells
// (the value Excel last saved, and the formula text) without any library, in the browser or
// in Node (DecompressionStream). Enough for the feasibility workbook; not a general parser.

// formula: the cell's own text; for a cell of a shared formula without its own text, `shared`
// names the group (si) so the reader of the sheet can rebuild it from the group's first cell.
export type XlsxCell = { value: number | string | boolean | null; formula: string | null; shared?: string; error?: boolean };

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// File name -> contents, for the requested ZIP entries only.
async function unzip(buffer: ArrayBuffer, wanted: (name: string) => boolean): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This is not an .xlsx file (no ZIP directory found).");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const files = new Map<string, string>();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error("The .xlsx file is damaged (ZIP directory).");
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLength = view.getUint16(p + 28, true);
    const extraLength = view.getUint16(p + 30, true);
    const commentLength = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLength));
    p += 46 + nameLength + extraLength + commentLength;
    if (!wanted(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.slice(start, start + size);
    if (method !== 0 && method !== 8) throw new Error(`Unsupported compression in ${name}.`);
    files.set(name, decoder.decode(method === 0 ? raw : await inflate(raw)));
  }
  return files;
}

const unescape = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? null;

export async function readXlsx(buffer: ArrayBuffer): Promise<{ sheets: string[]; read: (sheet: string) => Promise<Map<string, XlsxCell>> }> {
  const meta = await unzip(buffer, (n) => n === "xl/workbook.xml" || n === "xl/_rels/workbook.xml.rels" || n === "xl/sharedStrings.xml");
  const workbook = meta.get("xl/workbook.xml");
  const rels = meta.get("xl/_rels/workbook.xml.rels");
  if (!workbook || !rels) throw new Error("This is not an Excel workbook (.xlsx).");
  const targets = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target")]));
  const sheets = new Map(
    [...workbook.matchAll(/<sheet\b[^>]*>/g)].map((m) => {
      const target = targets.get(attr(m[0], "r:id")) ?? "";
      return [unescape(attr(m[0], "name") ?? ""), target.startsWith("/") ? target.slice(1) : `xl/${target}`] as const;
    }),
  );
  const shared = [...(meta.get("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    unescape([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")),
  );

  return {
    sheets: [...sheets.keys()],
    read: async (sheet) => {
      const part = sheets.get(sheet);
      if (!part) throw new Error(`Sheet "${sheet}" is not in this workbook.`);
      const xml = (await unzip(buffer, (n) => n === part)).get(part);
      if (!xml) throw new Error(`Sheet "${sheet}" could not be read.`);
      const cells = new Map<string, XlsxCell>();
      for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(m[1], "r");
        if (!ref) continue;
        const type = attr(m[1], "t");
        const body = m[2] ?? "";
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        const fm = /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(body);
        let value: number | string | boolean | null = null;
        if (v !== undefined)
          value =
            type === "s" ? (shared[Number(v)] ?? null) : type === "b" ? v === "1" : type === "str" || type === "e" ? unescape(v) : Number(v);
        else if (type === "inlineStr") value = unescape([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""));
        const si = fm && attr(fm[1], "t") === "shared" ? (attr(fm[1], "si") ?? undefined) : undefined;
        cells.set(ref, { value, formula: fm?.[2] ? unescape(fm[2]) : null, shared: si, ...(type === "e" ? { error: true } : {}) });
      }
      return cells;
    },
  };
}
