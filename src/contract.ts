/** A small, strict CSV contract validator for UTF-8 exports. No I/O. */
export type Contract = Readonly<{
  filename: string;
  headers: readonly string[];
  ids: readonly string[];
  sha256: string;
}>;

export type Verdict = {
  ok: boolean;
  checks: ReadonlyArray<{ name: string; ok: boolean; detail: string }>;
  actual: { sha256: string; rows: number; ids: readonly string[] };
};

/** RFC 4180-style quoted fields, doubled quotes, LF and CRLF, optional BOM.
 * Empty fields are preserved. Reject malformed quoting instead of guessing. */
export function parseCsv(text: string): string[][] {
  const csv = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [], field = "", mode: "plain" | "quoted" | "afterQuote" = "plain";
  const finishField = () => { row.push(field); field = ""; mode = "plain"; };
  const finishRow = () => { finishField(); rows.push(row); row = []; };
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (mode === "quoted") {
      if (c === '"') {
        if (csv[i + 1] === '"') { field += '"'; i++; }
        else mode = "afterQuote";
      } else field += c;
      continue;
    }
    if (c === ",") { finishField(); continue; }
    if (c === "\r" || c === "\n") {
      if (c === "\r") {
        if (csv[i + 1] !== "\n") throw new Error("Unquoted CR must be followed by LF");
        i++;
      }
      finishRow();
      continue;
    }
    if (mode === "afterQuote") throw new Error("Unexpected text after closing quote");
    if (c === '"') {
      if (field !== "") throw new Error("Unexpected quote in unquoted field");
      mode = "quoted";
    } else field += c;
  }
  if (mode === "quoted") throw new Error("Unclosed quoted field");
  if (row.length || field !== "" || mode === "afterQuote") finishRow();
  if (!rows.length) throw new Error("CSV has no header");
  if (rows.some(r => r.length !== rows[0].length)) throw new Error("Inconsistent column counts");
  return rows;
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes));
  return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
}

const same = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((value, i) => value === right[i]);

/** Hash exact bytes, without normalizing newlines/Unicode. Contract identifies expected records independently. */
export async function validateExport(filename: string, bytes: Uint8Array, contract: Contract): Promise<Verdict> {
  const digest = await sha256(bytes);
  const checks: Verdict["checks"][number][] = [];
  const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });
  add("Filename", filename === contract.filename, filename);
  add("SHA-256", digest === contract.sha256.toLowerCase(), digest);
  let rows = 0;
  let ids: string[] = [];
  try {
    const [header, ...records] = parseCsv(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    rows = records.length;
    const validHeader = same(header, contract.headers) && header.filter(h => h === "id").length === 1;
    add("Schema", validHeader, header.join(", "));
    const idIndex = header.indexOf("id");
    ids = idIndex === -1 ? [] : records.map(record => record[idIndex]);
    add("Data rows", rows === contract.ids.length, String(rows));
    add("Record IDs", validHeader && same(ids, contract.ids) && new Set(ids).size === ids.length, ids.join(", ") || "No IDs");
  } catch (error) {
    add("CSV syntax", false, error instanceof Error ? error.message : "Invalid CSV");
  }
  return { ok: checks.every(check => check.ok), checks, actual: { sha256: digest, rows, ids } };
}
