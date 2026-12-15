// Deterministic resume analysis: skills taxonomy, keyword coverage, impact, structure and bullet coaching.

type Skill = { name: string; cat: string; aliases: string[] }
const S = (cat: string, list: string) =>
  list.split('|').map(entry => { const [name, ...aliases] = entry.split(','); return { name, cat, aliases: [name, ...aliases] } as Skill })

export const SKILLS: Skill[] = [
  ...S('Languages', 'JavaScript,js,es6|TypeScript,ts|Python|Java|Go,golang|Rust|C++,cpp|C#,csharp|PHP|Ruby|Kotlin|Swift|SQL|Dart|Scala|R language|Bash,shell scripting'),
  ...S('Frontend', 'React,react.js,reactjs|Next.js,nextjs|Vue,vue.js,vuejs|Nuxt|Angular|Svelte,sveltekit|Redux,redux toolkit|Zustand|React Query,tanstack query|HTML,html5|CSS,css3|Tailwind,tailwindcss,tailwind css|Sass,scss|Styled Components|Vite|Webpack|Storybook|Accessibility,a11y,wcag|Responsive design|Web performance,core web vitals,lighthouse|Three.js,threejs|WebGL|GSAP|Framer Motion|Design systems,design system|Figma|SEO'),
  ...S('Backend', 'Node.js,node,nodejs|Express,express.js|NestJS|Django|Flask|FastAPI|Spring Boot,spring|Laravel|Rails,ruby on rails|GraphQL|REST,rest api,restful|gRPC|WebSockets,websocket,socket.io|Microservices|Serverless|Authentication,oauth,jwt,auth|Stripe|Razorpay|Prisma|tRPC'),
  ...S('Data', 'PostgreSQL,postgres|MySQL|MongoDB,mongo|Redis|SQLite|Supabase|Firebase|DynamoDB|Elasticsearch|Kafka|RabbitMQ|BigQuery|Snowflake|ETL|Pandas|NumPy|Data visualization,dashboards|Tableau|Power BI'),
  ...S('Cloud & DevOps', 'AWS,amazon web services|GCP,google cloud|Azure|Docker|Kubernetes,k8s|Terraform|CI/CD,ci cd,continuous integration|GitHub Actions|Jenkins|Vercel|Netlify|Cloudflare|Linux|Nginx|Monitoring,observability,datadog,grafana,prometheus|Sentry'),
  ...S('AI/ML', 'Machine learning,ml|Deep learning|LLM,llms,large language models|OpenAI,gpt|LangChain|RAG,retrieval augmented generation|Prompt engineering|PyTorch|TensorFlow|scikit-learn,sklearn|NLP,natural language processing|Computer vision|Vector database,pinecone,pgvector,weaviate|Hugging Face,huggingface'),
  ...S('Testing', 'Jest|Vitest|Cypress|Playwright|Testing Library,react testing library|Unit testing,unit tests|Integration testing,integration tests|E2E testing,end-to-end|TDD'),
  ...S('Mobile', 'React Native|Flutter|Android|iOS|Expo|PWA,progressive web app'),
  ...S('Practices', 'Git|Agile|Scrum|Code review,code reviews|System design|Mentoring,mentor,mentored,mentorship|Leadership,led a team,team lead|Stakeholder management,stakeholders|Product thinking,product sense|Documentation|A/B testing,ab testing,experimentation|Analytics,google analytics,mixpanel|Security,owasp|Performance optimization,optimisation'),
]

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const RX = new Map(SKILLS.map(s => [s.name, new RegExp('(^|[^a-z0-9+#.])(' + s.aliases.map(a => esc(a.toLowerCase())).join('|') + ')(?![a-z0-9+#])', 'i')]))
export function findSkills(text: string) {
  const t = text.toLowerCase()
  return SKILLS.filter(s => RX.get(s.name)!.test(t))
}
function skillCount(text: string, s: Skill) {
  const re = new RegExp(RX.get(s.name)!.source, 'gi'); return (text.match(re) ?? []).length
}

const STOP = new Set('a an the and or of to in on for with at by from as is are be been being this that these those it its our your you we they their will would can could should may might must have has had do does did not no yes but if then than so such into over under about across per via also more most very well able using use used work working team teams role company including include etc experience years year strong good great plus ability skills skill knowledge looking join help build building new who what which where when how all any each other some own'.split(' '))
const stem = (w: string) => w.length <= 5 ? w.replace(/s$/, '') : w.replace(/(ing|ed|es|s)$/, '')
export const words = (t: string) => (t.toLowerCase().match(/[a-z][a-z+#.]{2,}/g) ?? []).map(w => w.replace(/\.+$/, '')).filter(w => w.length > 2 && !STOP.has(w))

export function splitSentences(text: string) {
  return text
    .split(/\n|•|▪|◦|·|(?<=[.!?])\s+(?=[A-Z])/)
    .map(s => s.replace(/^[\s\-–—*>]+/, '').trim())
    .filter(s => s.length > 18 && s.split(' ').length > 3)
}

export const ACTION = ['led', 'built', 'shipped', 'designed', 'launched', 'reduced', 'increased', 'improved', 'migrated', 'architected', 'automated', 'optimized', 'optimised', 'delivered', 'created', 'implemented', 'scaled', 'owned', 'drove', 'mentored', 'developed', 'cut', 'grew', 'introduced', 'refactored', 'spearheaded', 'established', 'streamlined', 'saved', 'won']
const WEAK: [RegExp, string][] = [
  [/\bresponsible for\b/i, 'Start with what you did: “Led…”, “Built…”, “Owned…”.'],
  [/\bworked on\b/i, '“Worked on” hides your role — say what you built or changed.'],
  [/\bhelped (with|to)?\b/i, 'Be specific about your part: “Implemented…”, “Designed…”.'],
  [/\bvarious\b|\bmany\b|\bseveral\b/i, 'Replace vague words with a number.'],
  [/\bduties included\b/i, 'Duties describe the job, not your impact. Show a result.'],
  [/\bgood (knowledge|understanding)\b/i, 'Show the knowledge through a result instead of claiming it.'],
]
const METRIC = /(\d+(\.\d+)?\s?(%|x\b|k\b|m\b|\+|ms\b)|[$₹€£]\s?\d|\b\d+\s+[a-z]+|\d{2,})/i

const SECTIONS: [string, RegExp][] = [
  ['Summary', /^\s*(summary|profile|about me|objective)\b/im],
  ['Experience', /^\s*(experience|work experience|employment|professional experience)\b/im],
  ['Projects', /^\s*(projects|personal projects|selected projects)\b/im],
  ['Skills', /^\s*(skills|technical skills|tech stack|technologies)\b/im],
  ['Education', /^\s*(education|academics)\b/im],
]

export type Analysis = ReturnType<typeof analyze>

export function analyze(resume: string, jd: string) {
  const jdSkills = findSkills(jd)
    .map(s => ({ skill: s, weight: skillCount(jd, s) }))
    .sort((a, b) => b.weight - a.weight)
  const resSkills = new Set(findSkills(resume).map(s => s.name))
  const matched = jdSkills.filter(x => resSkills.has(x.skill.name))
  const missing = jdSkills.filter(x => !resSkills.has(x.skill.name))
  const extra = [...resSkills].filter(n => !jdSkills.some(x => x.skill.name === n))
  const wSum = jdSkills.reduce((s, x) => s + x.weight, 0) || 1
  const skillScore = jdSkills.length ? matched.reduce((s, x) => s + x.weight, 0) / wSum : 0.5

  // keyword coverage (non-skill words that matter in the JD)
  const skillWords = new Set(SKILLS.flatMap(s => s.aliases.flatMap(a => a.toLowerCase().split(/\s+/))))
  const freq = new Map<string, number>()
  const label = new Map<string, string>()
  for (const w of words(jd)) { if (skillWords.has(w) || w.length < 4) continue; const k = stem(w); freq.set(k, (freq.get(k) ?? 0) + 1); if (!label.has(k)) label.set(k, w) }
  const resStems = new Set(words(resume).map(stem))
  const keywords = [...freq.entries()].filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]).slice(0, 18)
    .map(([k, n]) => ({ word: label.get(k) ?? k, count: n, hit: resStems.has(k) }))
  const kwScore = keywords.length ? keywords.filter(k => k.hit).length / keywords.length : 0.5

  // bullets & impact
  const bullets = splitSentences(resume).filter(s => s.length < 260)
  const quantified = bullets.filter(b => METRIC.test(b))
  const actionStart = bullets.filter(b => ACTION.includes(b.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '')))
  const coach = bullets.flatMap(b => {
    const issues: string[] = []
    for (const [re, tip] of WEAK) if (re.test(b)) { issues.push(tip); break }
    if (!METRIC.test(b) && b.split(' ').length > 6) issues.push('Add a number — users, %, time saved, revenue or scale.')
    return issues.length ? [{ text: b, issues }] : []
  }).slice(0, 6)
  const impactScore = bullets.length ? Math.min(1, (quantified.length / bullets.length) * 1.6) * 0.7 + Math.min(1, actionStart.length / Math.max(1, bullets.length) * 2) * 0.3 : 0

  // structure
  const sections = SECTIONS.map(([n, re]) => ({ name: n, ok: re.test(resume) }))
  const contact = {
    email: /\S+@\S+\.\S+/.test(resume), phone: /(\+?\d[\d\s-]{8,}\d)/.test(resume),
    linkedin: /linkedin\.com\//i.test(resume), github: /github\.com\//i.test(resume) || /portfolio|\.dev\b|\.io\b/i.test(resume),
  }
  const wordCount = resume.trim().split(/\s+/).filter(Boolean).length
  const lengthOk = wordCount >= 300 && wordCount <= 900
  const structScore = (sections.filter(s => s.ok).length / sections.length) * 0.55 + (Object.values(contact).filter(Boolean).length / 4) * 0.3 + (lengthOk ? 0.15 : 0.05)

  // requirements (used for evidence mapping)
  const requirements = splitSentences(jd)
    .filter(s => /\b(you|experience|years|proficien|familiar|knowledge|build|ship|own|design|work|lead|must|should|bonus|nice to have|strong)\b/i.test(s))
    .slice(0, 12)

  const tips: string[] = []
  if (missing.length) tips.push(`Add the skills you genuinely have from: ${missing.slice(0, 5).map(m => m.skill.name).join(', ')}. Mention each where you used it, not only in a skills list.`)
  if (quantified.length / Math.max(1, bullets.length) < 0.4) tips.push(`Only ${quantified.length} of ${bullets.length} bullets have a number. Aim for at least half.`)
  if (!contact.linkedin) tips.push('Add your LinkedIn URL to the header.')
  if (!contact.github) tips.push('Link a GitHub profile or portfolio so reviewers can see real work.')
  sections.filter(s => !s.ok).forEach(s => tips.push(`Add a clear “${s.name}” heading — ATS parsers look for it.`))
  if (wordCount < 300) tips.push(`At ${wordCount} words your resume is thin — expand your strongest 2–3 roles or projects.`)
  if (wordCount > 900) tips.push(`At ${wordCount} words it’s long — cut older or less relevant bullets.`)
  const lowKw = keywords.filter(k => !k.hit).slice(0, 4).map(k => k.word)
  if (lowKw.length) tips.push(`The job description stresses words your resume doesn’t use: ${lowKw.join(', ')}.`)

  return {
    jdSkills, matched, missing, extra, keywords, bullets, quantified, actionStart, coach, sections, contact, wordCount, requirements, tips,
    scores: { skills: skillScore, keywords: kwScore, impact: impactScore, structure: structScore },
  }
}

export function overall(scores: Record<string, number>, semantic?: number) {
  if (semantic === undefined) return scores.skills * 0.4 + scores.keywords * 0.25 + scores.impact * 0.2 + scores.structure * 0.15
  return semantic * 0.3 + scores.skills * 0.3 + scores.keywords * 0.15 + scores.impact * 0.15 + scores.structure * 0.1
}

/** MiniLM cosine similarities sit roughly in 0.2–0.8 for related sentences; map that onto 0–1 for display. */
export const calibrate = (cos: number) => Math.max(0, Math.min(1, (cos - 0.2) / 0.6))
export const dot = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }

/** fallback evidence mapping without the model: Jaccard overlap on stemmed words */
export function lexicalEvidence(req: string, sentences: string[]) {
  const r = new Set(words(req).map(stem))
  let best = { text: '', score: 0 }
  for (const s of sentences) {
    const w = new Set(words(s).map(stem)); let inter = 0; r.forEach(x => w.has(x) && inter++)
    const sc = inter / Math.max(1, Math.min(r.size, 8)); if (sc > best.score) best = { text: s, score: sc }
  }
  return { ...best, score: Math.min(1, best.score) }
}
