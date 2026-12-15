# ResumeLens — private, on-device AI resume matcher

**Live demo → [https://utkarshcodes-dev.github.io/resume-lens/](https://utkarshcodes-dev.github.io/resume-lens/)**

Paste a job description and your resume, or drop a PDF. ResumeLens scores how well they fit and shows you what to fix. **It runs entirely in your browser**: no server, no API key and no uploads.

![ResumeLens results](docs/preview.png)

## How it works
- **Semantic AI match:** [`all-MiniLM-L6-v2`](https://huggingface.co/Xenova/all-MiniLM-L6-v2) sentence embeddings run via [Transformers.js](https://github.com/huggingface/transformers.js) inside a **Web Worker**.
  - The model (about 23 MB) downloads once and is then cached.
  - The ONNX runtime's WebAssembly is self-hosted.
- **Requirement → evidence mapping:** each requirement in the job description is matched to the closest line in your resume by cosine similarity, then labelled *strong*, *partial* or *gap*.
- **Skills engine:** a taxonomy of about 150 skills with aliases (e.g. `k8s` → Kubernetes). Missing skills are weighted by how often the job description mentions them.
- **Bullet coach:** flags weak phrasing ("responsible for", "worked on") and bullets without a measurable result.
- **ATS checks:** sections, contact links and length. Plus a printable report.
- **Graceful fallback:** if the model can't load, a keyword/lexical engine takes over automatically.

## Tech
React 19, TypeScript, Vite, @huggingface/transformers (Web Worker) and pdf.js for PDF text extraction.

## Run locally
```bash
npm install
npm run dev
```

Built by **[Utkarsh Singh](https://utkarshcodes.dev)** · MIT licence. Scores are guidance, not a hiring decision.
