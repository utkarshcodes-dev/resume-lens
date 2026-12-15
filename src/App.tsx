import { useEffect, useMemo, useRef, useState } from 'react'
import { FileUp, Sparkles, ShieldCheck, Cpu, Check, X, AlertTriangle, Printer, RotateCcw, Lightbulb, Gauge } from 'lucide-react'
import { analyze, overall, calibrate, dot, lexicalEvidence, splitSentences, type Analysis } from './analyze'
import { SAMPLE_JD, SAMPLE_RESUME } from './samples'

/* ---------- AI worker bridge ---------- */
type AiState = { status: 'idle' | 'loading' | 'ready' | 'error'; progress: number; loaded: number; total: number; error?: string }
let worker: Worker | null = null
let seq = 0
const pending = new Map<number, (d: { type: string; vectors?: number[][]; message?: string }) => void>()
function getWorker(onProgress: (p: number, l: number, t: number) => void) {
  if (!worker) {
    worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => {
      const d = e.data
      if (d.type === 'progress') onProgress(d.value, d.loaded, d.total)
      else pending.get(d.id)?.(d)
    }
  }
  return worker
}
function call(w: Worker, msg: object) {
  return new Promise<{ type: string; vectors?: number[][]; message?: string }>(res => { const id = ++seq; pending.set(id, d => { pending.delete(id); res(d) }); w.postMessage({ id, ...msg }) })
}

async function pdfText(file: File) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = import.meta.env.BASE_URL + 'pdf.worker.min.mjs'
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  let out = ''
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const c = await page.getTextContent()
    let lastY: number | null = null
    for (const it of c.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
      const y = it.transform[5]
      if (lastY !== null && Math.abs(y - lastY) > 4) out += '\n'
      out += it.str + (it.hasEOL ? '\n' : ' ')
      lastY = y
    }
    out += '\n'
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/* ---------- small UI pieces ---------- */
function Ring({ value, label }: { value: number; label: string }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    let raf = 0; const t0 = performance.now()
    const tick = (t: number) => { const p = Math.min(1, (t - t0) / 1300); setV(value * (1 - Math.pow(1 - p, 4))); if (p < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [value])
  const pct = Math.round(v * 100)
  const tone = value >= 0.75 ? 'great' : value >= 0.55 ? 'ok' : 'low'
  return (
    <div className={'ring ' + tone}>
      <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" className="track" /><circle cx="60" cy="60" r="52" className="bar" style={{ strokeDashoffset: 327 - 327 * v }} /></svg>
      <div><b>{pct}</b><span>{label}</span></div>
    </div>
  )
}
function Meter({ label, value, hint, icon }: { label: string; value: number; hint: string; icon?: React.ReactNode }) {
  return (
    <div className="meter">
      <div className="meter-top"><span>{icon}{label}</span><b>{Math.round(value * 100)}%</b></div>
      <div className="meter-bar"><i style={{ width: Math.round(value * 100) + '%' }} /></div>
      <small>{hint}</small>
    </div>
  )
}

type Evidence = { req: string; text: string; score: number }

export default function App() {
  const [resume, setResume] = useState('')
  const [jd, setJd] = useState('')
  const [useAi, setUseAi] = useState(true)
  const [ai, setAi] = useState<AiState>({ status: 'idle', progress: 0, loaded: 0, total: 0 })
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ a: Analysis; semantic?: number; evidence: Evidence[]; mode: 'ai' | 'lexical' } | null>(null)
  const [drag, setDrag] = useState(false)
  const [msg, setMsg] = useState('')
  const fileIn = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  const loadFile = async (f: File) => {
    setMsg('')
    try {
      if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) { setMsg('Reading PDF…'); setResume(await pdfText(f)); setMsg(`Loaded ${f.name}`) }
      else if (/\.(txt|md)$/i.test(f.name) || f.type.startsWith('text/')) { setResume(await f.text()); setMsg(`Loaded ${f.name}`) }
      else setMsg('Upload a PDF or .txt file — or paste the text.')
    } catch { setMsg('Couldn’t read that file. Try pasting the text instead.') }
  }

  const run = async () => {
    if (resume.trim().length < 120 || jd.trim().length < 80) { setMsg('Paste a full resume and job description (or try the samples).'); return }
    setMsg(''); setBusy(true)
    const a = analyze(resume, jd)
    const sentences = splitSentences(resume).slice(0, 80)
    let semantic: number | undefined
    let evidence: Evidence[] = a.requirements.map(req => ({ req, ...lexicalEvidence(req, sentences) }))
    let mode: 'ai' | 'lexical' = 'lexical'
    if (useAi) {
      try {
        if (ai.status !== 'ready') setAi(s => ({ ...s, status: 'loading' }))
        const w = getWorker((p, l, t) => setAi(s => ({ ...s, status: 'loading', progress: p, loaded: l, total: t })))
        const r = await call(w, { type: 'embed', texts: [resume.slice(0, 4000), jd.slice(0, 4000), ...a.requirements, ...sentences] })
        if (r.type === 'error' || !r.vectors) throw new Error(r.message)
        setAi(s => ({ ...s, status: 'ready', progress: 1 }))
        const [rv, jv, ...rest] = r.vectors
        const reqV = rest.slice(0, a.requirements.length), senV = rest.slice(a.requirements.length)
        evidence = a.requirements.map((req, i) => {
          let best = -1, bi = 0
          senV.forEach((v, j) => { const s = dot(reqV[i], v); if (s > best) { best = s; bi = j } })
          return { req, text: sentences[bi] ?? '', score: calibrate(best) }
        })
        // Whole-document cosine saturates for any two related texts, so "semantic fit" is how well,
        // on average, each requirement is covered by its closest resume line.
        semantic = evidence.length ? evidence.reduce((t, e) => t + e.score, 0) / evidence.length : calibrate(dot(rv, jv))
        mode = 'ai'
      } catch (e) {
        setAi(s => ({ ...s, status: 'error', error: String((e as Error)?.message ?? e) }))
        setMsg('The AI model couldn’t load on this network, so ResumeLens used its keyword engine instead.')
      }
    }
    setResult({ a, semantic, evidence: evidence.sort((x, y) => y.score - x.score), mode })
    setBusy(false)
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  const score = useMemo(() => result ? overall(result.a.scores, result.semantic) : 0, [result])
  const verdict = score >= 0.75 ? 'Strong match — apply with confidence.' : score >= 0.55 ? 'Good foundation — close the gaps below before applying.' : 'Significant gaps — tailor your resume to this role first.'
  const mb = (n: number) => (n / 1048576).toFixed(1) + ' MB'

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="./"><span className="logo"><Sparkles size={16} /></span>ResumeLens</a>
        <span className="priv"><ShieldCheck size={15} />Private — runs entirely in your browser</span>
      </header>

      <section className="hero">
        <div className="glow" aria-hidden />
        <p className="pill"><Cpu size={14} />On-device AI · no sign-up · no uploads</p>
        <h1>See your resume the way <span className="grad">the hiring filter</span> does.</h1>
        <p className="sub">Paste a job description and your resume. ResumeLens scores the fit, finds missing skills, maps each requirement to evidence in your resume and coaches your weakest bullets.</p>
      </section>

      <section className="inputs">
        <div className={'panel' + (drag ? ' drag' : '')} onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) loadFile(f) }}>
          <div className="panel-head"><h2><span className="num">1</span>Your resume</h2>
            <div className="row"><button className="ghost" onClick={() => fileIn.current?.click()}><FileUp size={15} />Upload PDF</button><button className="ghost" onClick={() => setResume(SAMPLE_RESUME)}>Sample</button></div>
          </div>
          <input ref={fileIn} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden onChange={e => e.target.files?.[0] && loadFile(e.target.files[0])} />
          <textarea value={resume} onChange={e => setResume(e.target.value)} placeholder="Paste your resume text here, or drop a PDF onto this box…" aria-label="Resume text" />
          <div className="count">{resume.trim() ? resume.trim().split(/\s+/).length : 0} words</div>
        </div>
        <div className="panel">
          <div className="panel-head"><h2><span className="num">2</span>Job description</h2><button className="ghost" onClick={() => setJd(SAMPLE_JD)}>Sample</button></div>
          <textarea value={jd} onChange={e => setJd(e.target.value)} placeholder="Paste the full job description…" aria-label="Job description" />
          <div className="count">{jd.trim() ? jd.trim().split(/\s+/).length : 0} words</div>
        </div>
      </section>

      <section className="go">
        <label className="switch">
          <input type="checkbox" checked={useAi} onChange={e => setUseAi(e.target.checked)} />
          <span className="knob" />
          <span><b>Deep AI match</b><small>Downloads a small language model (~23 MB) once, then works offline. Your text never leaves this device.</small></span>
        </label>
        <button className="cta" onClick={run} disabled={busy}>{busy ? (ai.status === 'loading' && ai.total ? `Loading model ${Math.round(ai.progress * 100)}%` : 'Analysing…') : <>Analyse fit <Sparkles size={17} /></>}</button>
        {busy && ai.status === 'loading' && ai.total > 0 && <div className="dl"><i style={{ width: ai.progress * 100 + '%' }} /><span>{mb(ai.loaded)} / {mb(ai.total)} · first run only</span></div>}
        {msg && <p className="msg" role="status">{msg}</p>}
      </section>

      {result && (
        <div className="results" ref={resultsRef}>
          <section className="score-card card">
            <Ring value={score} label="match score" />
            <div className="score-copy">
              <p className="eyebrow">{result.mode === 'ai' ? 'AI semantic + keyword analysis' : 'Keyword engine'}</p>
              <h2>{verdict}</h2>
              <div className="meters">
                {result.semantic !== undefined && <Meter icon={<Cpu size={14} />} label="Semantic fit" value={result.semantic} hint="How close the meaning of your resume is to the role" />}
                <Meter label="Skills coverage" value={result.a.scores.skills} hint={`${result.a.matched.length} of ${result.a.jdSkills.length} required skills found`} />
                <Meter label="Keyword match" value={result.a.scores.keywords} hint="Role-specific language the JD repeats" />
                <Meter label="Impact" value={result.a.scores.impact} hint={`${result.a.quantified.length} of ${result.a.bullets.length} lines show a measurable result`} />
                <Meter label="ATS structure" value={result.a.scores.structure} hint="Sections, contact links and length" />
              </div>
            </div>
            <div className="score-actions"><button className="ghost" onClick={() => window.print()}><Printer size={15} />Save report</button><button className="ghost" onClick={() => { setResult(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><RotateCcw size={15} />New check</button></div>
          </section>

          <section className="grid2">
            <div className="card">
              <h3>Skills the role asks for</h3>
              <div className="chips">
                {result.a.matched.map(m => <span key={m.skill.name} className="chip hit"><Check size={13} />{m.skill.name}</span>)}
                {result.a.missing.map(m => <span key={m.skill.name} className="chip miss"><X size={13} />{m.skill.name}{m.weight > 1 && <em>×{m.weight}</em>}</span>)}
                {!result.a.jdSkills.length && <p className="muted">No known technical skills detected in the job description.</p>}
              </div>
              {result.a.extra.length > 0 && <><h4>Also on your resume</h4><div className="chips">{result.a.extra.slice(0, 14).map(n => <span key={n} className="chip plain">{n}</span>)}</div></>}
            </div>
            <div className="card">
              <h3>Words the job description repeats</h3>
              <div className="kw">{result.a.keywords.map(k => <span key={k.word} className={k.hit ? 'hit' : 'miss'} style={{ fontSize: 13 + Math.min(10, k.count * 2) }}>{k.word}</span>)}</div>
              <p className="muted sm">Highlighted words already appear in your resume. Faded ones don’t.</p>
            </div>
          </section>

          <section className="card">
            <h3>Requirement → your evidence</h3>
            <p className="muted sm">{result.mode === 'ai' ? 'For each requirement, the AI model found the line in your resume closest in meaning.' : 'For each requirement, the closest line by shared words.'}</p>
            <ol className="evidence">
              {result.evidence.map((e, i) => (
                <li key={i} style={{ animationDelay: i * 60 + 'ms' }}>
                  <div className="req">{e.req}</div>
                  <div className={'ev ' + (e.score >= .6 ? 'strong' : e.score >= .35 ? 'partial' : 'weak')}>
                    <div className="ev-meter"><i style={{ width: Math.round(e.score * 100) + '%' }} /></div>
                    <span className="ev-label">{e.score >= .6 ? 'Strong evidence' : e.score >= .35 ? 'Partial' : 'Gap'}</span>
                    <p>{e.score >= .2 && e.text ? <>“{e.text}”</> : <em>Nothing in your resume clearly covers this.</em>}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="grid2">
            <div className="card">
              <h3><Gauge size={17} />Bullet coach</h3>
              {result.a.coach.length ? (
                <ul className="coach">{result.a.coach.map((c, i) => <li key={i}><p>“{c.text}”</p>{c.issues.map(t => <span key={t}><AlertTriangle size={13} />{t}</span>)}</li>)}</ul>
              ) : <p className="muted">Your bullets are specific and measurable — nice.</p>}
            </div>
            <div className="card">
              <h3><Lightbulb size={17} />What to fix first</h3>
              <ol className="tips">{result.a.tips.slice(0, 7).map((t, i) => <li key={i}>{t}</li>)}</ol>
              <div className="checks">
                {result.a.sections.map(s => <span key={s.name} className={s.ok ? 'ok' : 'no'}>{s.ok ? <Check size={13} /> : <X size={13} />}{s.name}</span>)}
                {Object.entries(result.a.contact).map(([k, v]) => <span key={k} className={v ? 'ok' : 'no'}>{v ? <Check size={13} /> : <X size={13} />}{k === 'github' ? 'GitHub / portfolio' : k[0].toUpperCase() + k.slice(1)}</span>)}
              </div>
            </div>
          </section>
        </div>
      )}

      <footer className="foot">
        <p>Built by <a href="https://utkarshcodes.dev" target="_blank" rel="noopener">Utkarsh Singh</a> · <a href="https://github.com/utkarshcodes-dev/resume-lens" target="_blank" rel="noopener">Source on GitHub</a></p>
        <p className="muted sm">Uses all-MiniLM-L6-v2 sentence embeddings via Transformers.js. Scores are guidance, not a hiring decision.</p>
      </footer>
    </div>
  )
}
