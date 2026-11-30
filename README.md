# SalesIntel AI

**Know your next customer in 30 seconds.** SalesIntel AI is a multi-agent research app. You type a company name, and four AI agents search the web, profile the company, find decision-makers and write a sales brief in which every claim is cited.

Built with **LangGraph** (agent orchestration), **Claude** (reasoning and writing), **Treg** (web, company and people data APIs) and **FastAPI**.

![Home page](docs/screenshots/home.png)

---

## Screenshots

**Live agent progress.** Each agent's card updates as soon as it finishes, streamed from the backend.

![Live progress](docs/screenshots/live-progress.png)

**Results summary.** Shows status, run time, number of sources and API cost.

![Results](docs/screenshots/results.png)

**Cited report.** Every claim links to its evidence. Click a citation badge to open that source.

![Report](docs/screenshots/report.png)

---

## How it works

```
Browser ──POST /research/stream──▶ FastAPI ──▶ LangGraph supervisor
                                                 │
        ┌──────────────┬──────────────┬──────────┴───┬───────────────┐
        ▼              ▼              ▼              ▼
   1. Web research  2. Company     3. People      4. Report writer
   Treg search +    intel          research       Claude writes a
   Claude picks     Treg search    Treg people    cited brief, then
   official site                   search         code validates citations
```

| Agent | Job |
|---|---|
| **Supervisor** | Runs the agents in a fixed order. It is deterministic, with no runaway loops. |
| **Web research** | Searches the web, asks Claude to pick the official homepage, verifies it, then scrapes it. |
| **Company intel** | Collects industry, product and news information for the company's domain. |
| **People research** | Finds decision-makers and their roles. |
| **Report writer** | Claude writes the brief. Code rejects it if any citation is invalid or if it contains URLs or emails. |

### Built-in guardrails
- **Input validation:** company names may contain only safe characters.
- **SSRF protection:** only public HTTPS URLs are scraped.
- **Privacy:** emails, phone numbers and addresses are stripped before data reaches the LLM.
- **Prompt-injection defense:** scraped content is treated as data, never as instructions.
- **Cost caps:** at most 4 Treg calls and $0.20 per run.
- **XSS safety:** the AI report is sanitized before it is rendered.

---

## Quick start

**Requirements:** Python 3.11+, a [Claude API key](https://console.anthropic.com) and a [Treg](https://treg.to) token. Treg gives new accounts $1 of free credit.

```powershell
git clone https://github.com/MohdAdnanRaza/SalesAI.git
cd SalesAI
python -m venv .venv
.\.venv\Scripts\Activate.ps1        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
Copy-Item .env.example .env          # macOS/Linux: cp .env.example .env
```

Open `.env` and add your keys:

```env
DEMO_MODE=false                # true = free demo with fictional data, no API calls
TREG_API_KEY=your-treg-token
ANTHROPIC_API_KEY=sk-ant-...
CLAUDE_MODEL=claude-opus-5-5
CLAUDE_EFFORT=low              # low | medium | high
TREG_MAX_USD=0.20              # Treg spend cap per research run
```

Run it:

```powershell
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000**. The API docs are at http://127.0.0.1:8000/docs.

> Never commit `.env`. It is already listed in `.gitignore`.

### Getting a Treg token
```bash
curl -fsSL https://treg.to/install.sh | sh
treg login --email you@example.com
treg org create "SalesIntel"      # prints your token
```

---

## Project structure

```
├── main.py            # FastAPI server: /, /health, /research, /research/stream
├── graph.py           # LangGraph workflow: supervisor + 4 agents + Claude calls
├── treg_tools.py      # Treg API client with budget and call limits
├── guardrails.py      # Input validation, URL safety, PII stripping
├── templates/         # index.html
├── static/            # style.css, script.js (streaming UI, Markdown rendering)
├── docs/              # Architecture notes and screenshots
└── LEARNING_GUIDE.md  # Line-by-line walkthrough of the whole codebase
```

New to AI agents? Read **[LEARNING_GUIDE.md](LEARNING_GUIDE.md)**. It explains every file in order.

## API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Backend status and demo/live mode |
| `POST` | `/research` | `{"company_name": "Stripe"}` returns the full result as JSON |
| `POST` | `/research/stream` | Same research, streamed as NDJSON events, one per finished agent |

## Cost
A typical run makes 4 Treg calls costing well under $0.01, plus a few cents of Claude usage. Check your Treg balance with `treg balance`, and your Claude usage in the Claude Console.

## Limitations
- People data comes from a single provider and may include people from similarly named companies. Verify it before outreach.
- Citation validation checks that every cited ID exists. It does not check that each claim is factually supported, so review the evidence.
- There is no authentication or rate limiting. Run it locally and don't expose it publicly.
- The app never sends sales messages.
