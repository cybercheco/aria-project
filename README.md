# ⚡ ARIA — Architecture & Requirements Intelligence Agent

An AI-powered assistant for IT Solution Architects, built with React + Claude.

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Add your Anthropic API key
cp .env.example .env
# Edit .env and set VITE_ANTHROPIC_API_KEY=sk-ant-...

# 3. Run locally
npm run dev
# → http://localhost:3000

# 4. Build for production
npm run build
```

---

## 🔑 API Key Setup

ARIA supports two deployment modes:

### Mode 1: Claude.ai Artifact (no key needed)
- Open Claude.ai → Settings → Profile → Feature Preview
- Enable **"Create AI-powered artifacts"**
- Paste the contents of `src/App.jsx` as a React artifact
- The sandbox handles auth automatically

### Mode 2: Local / Hosted App
Create a `.env` file:
```
VITE_ANTHROPIC_API_KEY=sk-ant-api03-...
```

Then update `callClaudeAPI()` in `src/App.jsx` to include:
```js
"x-api-key": import.meta.env.VITE_ANTHROPIC_API_KEY,
```

> ⚠️ Never expose your API key in a public deployment. Use a backend proxy for production.

---

## 🏗️ Features

| Feature | Description |
|---|---|
| 💬 Conversational AI | Full multi-turn chat with context memory |
| 📊 Mermaid Diagrams | Live-rendered architecture diagrams |
| 📝 Rich Markdown | Headers, bullets, code blocks, inline code |
| ☁️ Cloud Architecture | AWS, Azure, GCP design advice |
| 🔒 Security Design | Zero Trust, compliance, IAM patterns |
| 💰 Cost Estimation | FinOps and right-sizing guidance |
| 📄 Documentation | HLD, LLD, RFP, RFI generation |
| ⚡ IaC Snippets | Terraform, Bicep, Pulumi code |

---

## 📁 Project Structure

```
aria-project/
├── src/
│   ├── App.jsx          # Main ARIA agent component (all-in-one)
│   └── main.jsx         # React entry point
├── index.html
├── vite.config.js
├── package.json
└── README.md
```

---

## 🛠️ Customisation

All configuration is at the top of `src/App.jsx`:

- **`SYSTEM_PROMPT`** — Change ARIA's persona, expertise, or behaviour
- **`SUGGESTED_PROMPTS`** — Edit the quick-start prompt chips
- **`callClaudeAPI()`** — Swap in a different model or backend

---

## 📌 Notes

- Mermaid diagrams load from CDN (`cdnjs.cloudflare.com`) — requires internet access
- Google Fonts loaded from CDN for typography
- No localStorage or external state — all conversation state is in-memory
