import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { parseCsv, sha256, validateExport } from "../src/contract.ts";
import { bytesFor, contractFor } from "../src/fixtures.ts";
import { saveUnique } from "../src/save-unique.ts";

const bytes = (value: string) => new TextEncoder().encode(value);

test("quoted commas, escaped quotes, CRLF and embedded newline", () => {
  assert.deepEqual(parseCsv('id,name\r\nN-1,"A, B""C\nD"\r\n'), [["id","name"],["N-1",'A, B"C\nD']]);
});
test("BOM, LF, final row without a newline, and empty fields", () => {
  assert.deepEqual(parseCsv('\uFEFFid,name\nX,\nY,""'), [["id","name"],["X",""],["Y",""]]);
});
test("invalid quote, bare CR, uneven fields, empty CSV rejected", () => {
  for (const bad of ['id,name\n1,"unterminated', 'id,name\n1,"x"foo', 'id,name\n1,a"b', 'id,name\r1,x', 'id,name\n1', '']) {
    assert.throws(() => parseCsv(bad), bad);
  }
});
test("SHA-256 known vector independently specified", async () => {
  assert.equal(await sha256(bytes("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
test("North passes exactly", async () => {
  const result = await validateExport("report.csv", bytesFor("north"), contractFor("north"));
  assert.equal(result.ok, true);
  assert.deepEqual(result.actual.ids, ["N-101","N-102"]);
  assert.equal(result.actual.rows, 2);
});
test("South passes against its own contract", async () => {
  const result = await validateExport("report.csv", bytesFor("south"), contractFor("south"));
  assert.equal(result.ok, true);
});
test("same name and count but wrong records fail identity and hash", async () => {
  const result = await validateExport("report.csv", bytesFor("south"), contractFor("north"));
  assert.equal(result.ok, false);
  assert.deepEqual(result.checks.map(({name, ok}) => [name, ok]), [
    ["Filename", true], ["SHA-256", false], ["Schema", true], ["Data rows", true], ["Record IDs", false]
  ]);
});
test("same IDs but changed totals fail exact content hash", async () => {
  const changed = bytes(new TextDecoder().decode(bytesFor("north")).replace("125", "999"));
  const result = await validateExport("report.csv", changed, contractFor("north"));
  assert.equal(result.ok, false);
  assert.equal(result.checks.find(c => c.name === "Record IDs")?.ok, true);
  assert.equal(result.checks.find(c => c.name === "SHA-256")?.ok, false);
});
test("a filename suffix alone fails the strict filename check", async () => {
  const result = await validateExport("report-1.csv", bytesFor("north"), contractFor("north"));
  assert.equal(result.ok, false);
  assert.deepEqual(result.checks.filter(c => !c.ok).map(c => c.name), ["Filename"]);
});
test("invalid UTF-8 bytes produce a failed CSV check", async () => {
  const result = await validateExport("report.csv", new Uint8Array([0xff, 0xfd]), contractFor("north"));
  assert.equal(result.ok, false);
  assert.equal(result.checks.find(c => c.name === "CSV syntax")?.ok, false);
});
test("strict schema, row count and duplicate IDs cannot pass", async () => {
  const bad = bytes("id,id,total\nN-101,N-101,125\nN-101,N-101,275\nN-101,N-101,300");
  const result = await validateExport("report.csv", bad, contractFor("north"));
  for (const name of ["Schema","Data rows","Record IDs"]) assert.equal(result.checks.find(c => c.name === name)?.ok, false);
});
test("atomic unique path never overwrites existing file even concurrently", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dc-unit-"));
  try {
    await writeFile(join(dir, "report.csv"), "original");
    const content = [bytesFor("north"), bytesFor("south")];
    const paths = await Promise.all(content.map(data => saveUnique(dir, "report.csv", data)));
    assert.deepEqual(new Set(paths.map(p => basename(p))), new Set(["report-1.csv","report-2.csv"]));
    assert.deepEqual(await readFile(paths[0]), Buffer.from(content[0]));
    assert.deepEqual(await readFile(paths[1]), Buffer.from(content[1]));
    assert.equal(await readFile(join(dir, "report.csv"), "utf8"), "original");
  } finally { await rm(dir, {recursive:true, force:true}); }
});
test("unsafe names are rejected and create no files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dc-unit-"));
  try {
    for (const name of ["../report.csv","..\\report.csv","/report.csv","C:evil.csv","CON.csv","report.csv.",""]) {
      await assert.rejects(saveUnique(dir,name,bytes("x")), /Unsafe filename/);
    }
    assert.deepEqual(await readdir(dir), []);
  } finally { await rm(dir, {recursive:true, force:true}); }
});
