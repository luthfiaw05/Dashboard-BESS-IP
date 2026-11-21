// Excel formula parser for the feasibility workbook: tokens -> AST, plus shifting of relative
// references (for shared formulas). Covers the syntax the workbook uses: numbers, strings,
// booleans, cell / range references (with $ anchors and quoted sheet names), functions
// (incl. _xlfn.LET with _xlpm. names), unary -/+, %, ^, * /, + -, & and comparisons.
// No imports, so Node can run it directly (scripts/feasibility-engine-check.mts).

export type Ref = { sheet?: string; col: number; row: number; colAbs: boolean; rowAbs: boolean };
export type Node =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "bool"; v: boolean }
  | { t: "err"; v: string }
  | { t: "ref"; ref: Ref }
  | { t: "range"; from: Ref; to: Ref }
  | { t: "name"; name: string }
  | { t: "func"; name: string; args: Node[] }
  | { t: "unary"; op: "-" | "+"; arg: Node }
  | { t: "percent"; arg: Node }
  | { t: "bin"; op: string; left: Node; right: Node }
  | { t: "array"; rows: Node[][] };

type Token =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "err"; v: string }
  | { k: "ref"; ref: Ref; to?: Ref }
  | { k: "word"; v: string }
  | { k: "op"; v: string }
  | { k: "paren"; v: "(" | ")" }
  | { k: "comma" }
  | { k: "brace"; v: "{" | "}" }
  | { k: "semi" };

export const colToNum = (s: string) => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const numToCol = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
export const parseAddress = (a: string) => {
  const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(a);
  if (!m) throw new Error(`Bad address ${a}`);
  return { col: colToNum(m[1]), row: Number(m[2]) };
};
export const address = (col: number, row: number) => `${numToCol(col)}${row}`;

const CELL = /^(\$?)([A-Z]{1,3})(\$?)(\d+)/i;

function readCell(src: string, i: number, sheet?: string): { ref: Ref; end: number } | null {
  const m = CELL.exec(src.slice(i));
  if (!m) return null;
  const next = src[i + m[0].length];
  if (next && /[A-Za-z0-9_.(]/.test(next)) return null; // a function or name, not a reference
  return {
    ref: { sheet, colAbs: m[1] === "$", col: colToNum(m[2]), rowAbs: m[3] === "$", row: Number(m[4]) },
    end: i + m[0].length,
  };
}

export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const pushRef = (sheet: string | undefined) => {
    const a = readCell(src, i, sheet);
    if (!a) throw new Error(`Bad reference at ${src.slice(i, i + 20)}`);
    i = a.end;
    if (src[i] === ":") {
      const b = readCell(src, i + 1, sheet);
      if (!b) throw new Error(`Bad range at ${src.slice(i, i + 20)}`);
      i = b.end;
      out.push({ k: "ref", ref: a.ref, to: b.ref });
    } else out.push({ k: "ref", ref: a.ref });
  };
  while (i < src.length) {
    const ch = src[i];
    if (ch === " " || ch === "\n" || ch === "\r" || ch === "\t") {
      i++;
    } else if (ch === '"') {
      let s = "";
      i++;
      for (;;) {
        if (i >= src.length) throw new Error("Unterminated string");
        if (src[i] === '"') {
          if (src[i + 1] === '"') {
            s += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        s += src[i++];
      }
      out.push({ k: "str", v: s });
    } else if (ch === "'") {
      const close = src.indexOf("'!", i + 1);
      if (close < 0) throw new Error("Bad quoted sheet name");
      const sheet = src.slice(i + 1, close).replace(/''/g, "'");
      i = close + 2;
      pushRef(sheet);
    } else if (ch === "#") {
      const m = /^#(NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A)/.exec(src.slice(i));
      if (!m) throw new Error(`Bad error literal at ${src.slice(i, i + 10)}`);
      out.push({ k: "err", v: m[0] });
      i += m[0].length;
    } else if (/[0-9.]/.test(ch)) {
      const m = /^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/i.exec(src.slice(i))!;
      out.push({ k: "num", v: Number(m[0]) });
      i += m[0].length;
    } else if (ch === "(" || ch === ")") {
      out.push({ k: "paren", v: ch });
      i++;
    } else if (ch === ",") {
      out.push({ k: "comma" });
      i++;
    } else if (ch === "{" || ch === "}") {
      out.push({ k: "brace", v: ch });
      i++;
    } else if (ch === ";") {
      out.push({ k: "semi" });
      i++;
    } else if ("+-*/^&%".includes(ch)) {
      out.push({ k: "op", v: ch });
      i++;
    } else if (ch === "<" || ch === ">" || ch === "=") {
      const two = src.slice(i, i + 2);
      const op = two === "<=" || two === ">=" || two === "<>" ? two : ch;
      out.push({ k: "op", v: op });
      i += op.length;
    } else if (ch === "$" || /[A-Za-z_]/.test(ch)) {
      // Sheet!A1, A1 / A1:B2, or a function / name / TRUE / FALSE.
      const word = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i))?.[0] ?? "";
      if (word && src[i + word.length] === "!") {
        i += word.length + 1;
        pushRef(word);
      } else if (readCell(src, i)) {
        pushRef(undefined);
      } else if (word) {
        out.push({ k: "word", v: word });
        i += word.length;
      } else throw new Error(`Unexpected ${ch}`);
    } else throw new Error(`Unexpected character ${ch} in ${src}`);
  }
  return out;
}

// Precedence (Excel): comparison < & < + - < * / < ^ < % < unary.
const BINARY: Record<string, number> = { "=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5 };

export function parse(src: string): Node {
  const tokens = tokenize(src.startsWith("=") ? src.slice(1) : src);
  let p = 0;
  const peek = () => tokens[p];

  function primary(): Node {
    const tok = tokens[p++];
    if (!tok) throw new Error(`Unexpected end of formula: ${src}`);
    switch (tok.k) {
      case "num":
        return { t: "num", v: tok.v };
      case "str":
        return { t: "str", v: tok.v };
      case "err":
        return { t: "err", v: tok.v };
      case "ref":
        return tok.to ? { t: "range", from: tok.ref, to: tok.to } : { t: "ref", ref: tok.ref };
      case "paren": {
        if (tok.v !== "(") throw new Error(`Unexpected ) in ${src}`);
        const inner = expr(1);
        expect(")");
        return inner;
      }
      case "brace": {
        // Array constant {a,b;c,d}: "," separates columns, ";" rows.
        if (tok.v !== "{") throw new Error(`Unexpected } in ${src}`);
        const rows: Node[][] = [[]];
        for (;;) {
          rows[rows.length - 1].push(expr(1));
          const sep = tokens[p++];
          if (sep?.k === "comma") continue;
          if (sep?.k === "semi") {
            rows.push([]);
            continue;
          }
          if (sep?.k === "brace" && sep.v === "}") break;
          throw new Error(`Bad array constant in ${src}`);
        }
        return { t: "array", rows };
      }
      case "op":
        if (tok.v === "-" || tok.v === "+") return { t: "unary", op: tok.v, arg: postfix(primary()) };
        throw new Error(`Unexpected operator ${tok.v} in ${src}`);
      case "word": {
        const next = peek();
        if (next?.k === "paren" && next.v === "(") {
          p++;
          const args: Node[] = [];
          if (!(peek()?.k === "paren" && (peek() as { v: string }).v === ")")) {
            for (;;) {
              args.push(expr(1));
              if (peek()?.k === "comma") {
                p++;
                continue;
              }
              break;
            }
          }
          expect(")");
          return { t: "func", name: tok.v.toUpperCase().replace(/^_XLFN\./, "").replace(/^_XLWS\./, ""), args };
        }
        const upper = tok.v.toUpperCase();
        if (upper === "TRUE" || upper === "FALSE") return { t: "bool", v: upper === "TRUE" };
        return { t: "name", name: tok.v.replace(/^_xlpm\./i, "").toLowerCase() };
      }
      default:
        throw new Error(`Unexpected token in ${src}`);
    }
  }

  function postfix(n: Node): Node {
    while (peek()?.k === "op" && (peek() as { v: string }).v === "%") {
      p++;
      n = { t: "percent", arg: n };
    }
    return n;
  }

  function expect(v: ")") {
    const tok = tokens[p++];
    if (!tok || tok.k !== "paren" || tok.v !== v) throw new Error(`Expected ${v} in ${src}`);
  }

  // Precedence climbing; all binary operators are left-associative in Excel (2^3^2 = 64),
  // and unary minus binds tighter than ^ (-2^2 = 4), handled in primary().
  function expr(minPrec: number): Node {
    let left = postfix(primary());
    for (;;) {
      const tok = peek();
      if (!tok || tok.k !== "op" || !(tok.v in BINARY)) return left;
      const prec = BINARY[tok.v];
      if (prec < minPrec) return left;
      p++;
      left = { t: "bin", op: tok.v, left, right: expr(prec + 1) };
    }
  }

  const tree = expr(1);
  if (p !== tokens.length) throw new Error(`Unexpected trailing tokens in ${src}`);
  return tree;
}

// Re-writes a formula's relative references by (dRow, dCol): the text of a shared formula
// in another cell of its range.
export function shiftFormula(src: string, dRow: number, dCol: number): string {
  const tokens = tokenize(src.startsWith("=") ? src.slice(1) : src);
  const ref = (r: Ref) =>
    `${r.colAbs ? "$" : ""}${numToCol(r.col + (r.colAbs ? 0 : dCol))}${r.rowAbs ? "$" : ""}${r.row + (r.rowAbs ? 0 : dRow)}`;
  const sheet = (s?: string) => (s === undefined ? "" : /^[A-Za-z_][A-Za-z0-9_.]*$/.test(s) ? `${s}!` : `'${s.replace(/'/g, "''")}'!`);
  return tokens
    .map((tok) => {
      switch (tok.k) {
        case "num":
          return String(tok.v);
        case "str":
          return `"${tok.v.replace(/"/g, '""')}"`;
        case "err":
          return tok.v;
        case "ref":
          return sheet(tok.ref.sheet) + ref(tok.ref) + (tok.to ? `:${ref(tok.to)}` : "");
        case "word":
          return tok.v;
        case "op":
          return tok.v;
        case "paren":
          return tok.v;
        case "comma":
          return ",";
        case "brace":
          return tok.v;
        case "semi":
          return ";";
      }
    })
    .join("");
}
