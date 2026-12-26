import { useState } from "react";
import { createRoot } from "react-dom/client";
import { validateExport, type Verdict } from "./contract.ts";
import { bytesFor, contractFor, samples, type Sample } from "./fixtures.ts";
import "./style.css";

function download(sample: Sample) {
  const blob = new Blob([Uint8Array.from(bytesFor(sample))], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "report.csv";
  document.body.append(a); a.click(); a.remove();
  // Give the browser time to consume the object URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function App() {
  const [expected, setExpected] = useState<Sample>("north");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Verdict | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const contract = contractFor(expected);

  async function check() {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setError("This demo accepts CSV files up to 2 MB."); setResult(null); return; }
    setWorking(true); setError(""); setResult(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      // A browser may add suffixes when saving multiple files. Exact contract is
      // deliberate; user can still inspect the other checks when filenames differ.
      setResult(await validateExport(file.name, bytes, contract));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Validation could not run");
    } finally { setWorking(false); }
  }
  return (
    <main>
      <header className="top">
        <div className="mark">DC</div><span>Download Contract <small> / test lab</small></span><span className="badge">LOCAL • NO UPLOADS</span>
      </header>
      <section className="hero">
        <p className="eyebrow">01 / EXPORT INTEGRITY</p>
        <h1>A filename is not a contract.</h1>
        <p>Two exports can share a filename and row count while carrying different data. Check the records and exact bytes, not just the download event.</p>
      </section>
      <section aria-labelledby="sample-heading" className="section">
        <div className="section-head"><div><p className="eyebrow">STEP 01</p><h2 id="sample-heading">Download a sample</h2></div><code>report.csv × 2</code></div>
        <div className="samples">
          {(Object.keys(samples) as Sample[]).map(sample => <article key={sample} className="sample">
            <div className="sample-top"><span className="region">{samples[sample].label}</span><span className="badge">2 RECORDS</span></div>
            <p className="ids">{samples[sample].ids.join(" · ")}</p>
            <div className="filename">report.csv</div>
            <button type="button" className="primary" onClick={() => download(sample)}>Download {sample} CSV <span aria-hidden="true">↓</span></button>
          </article>)}
        </div>
      </section>
      <section aria-labelledby="contract-heading" className="section">
        <div className="section-head"><div><p className="eyebrow">STEP 02</p><h2 id="contract-heading">Verify the downloaded copy</h2></div></div>
        <div className="verify-grid">
          <div>
            <label htmlFor="expected">Expected region</label>
            <select id="expected" value={expected} disabled={working} onChange={event => {
              setExpected(event.target.value as Sample); setResult(null); setError("");
            }}>
              <option value="north">North region (N-101, N-102)</option>
              <option value="south">South region (S-201, S-202)</option>
            </select>
            <label htmlFor="csv">Downloaded CSV file</label>
            <input id="csv" type="file" accept=".csv,text/csv" disabled={working} onChange={event => {
              setFile(event.target.files?.[0] ?? null); setResult(null); setError("");
            }} />
            <p className="hint">Only read in this browser. The suggested name is part of the selected contract. Browser-added suffixes are shown as filename mismatches; inspect the content checks separately.</p>
            <button className="primary" type="button" onClick={() => void check()} disabled={!file || working}>{working ? "Checking…" : "Run contract check"}</button>
          </div>
          <div className="expectation">
            <p className="eyebrow">INDEPENDENT REFERENCE</p>
            <dl>
              <dt>Expected filename</dt><dd>{contract.filename}</dd>
              <dt>Expected records</dt><dd>{contract.ids.join(", ")}</dd>
              <dt>Expected row count</dt><dd>{contract.ids.length}</dd>
              <dt>Expected SHA-256</dt><dd className="hash">{contract.sha256}</dd>
            </dl>
          </div>
        </div>
        <div className="result" aria-live="polite">
          {error && <p className="fail">{error}</p>}
          {result ? <>
            <h3 className={result.ok ? "pass" : "fail"}>{result.ok ? "PASS — contract matches" : "FAIL — contract mismatch"}</h3>
            <ul className="checks">{result.checks.map(item => <li key={item.name}>
              <span className={item.ok ? "pill pass" : "pill fail"}>{item.ok ? "PASS" : "FAIL"}</span><strong>{item.name}</strong><span className="detail">{item.detail}</span>
            </li>)}</ul>
          </> : !error && <p className="hint">Select a downloaded sample, then run the check.</p>}
        </div>
      </section>
      <aside className="note">
        <h3>Try the negative control</h3>
        <p>Download South, keep North as expected, and verify. The name and row count may pass, but IDs and SHA-256 fail. The included Node helper reserves a unique path for every download to prevent accidental overwrite.</p>
      </aside>
      <footer>Synthetic data only · Strict UTF-8 CSV · Byte-exact hashes · No external API or upload. Not a browser bug report or security certification.</footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
