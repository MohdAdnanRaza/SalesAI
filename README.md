# SalesIntel AI
Beginner-friendly local tutorial project. Python 3.11 recommended.

## 1. Install
Open a terminal in this folder.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```
On macOS/Linux use `source .venv/bin/activate` and `cp .env.example .env`.

## 2. Run (offline demo first)
Terminal: `python -m uvicorn main:app --host 127.0.0.1 --port 8000`
Open http://127.0.0.1:8000 and enter any company name. Demo data is explicitly fictional. API docs: http://127.0.0.1:8000/docs.

## 3. Live mode: required preflight before filming
Get an org-scoped key from https://treg.to/ and a Claude (Anthropic) API key from https://console.anthropic.com. Put both in `.env`; never commit or display them. Set DEMO_MODE=false and restart backend. The REST method and auth are documented, but exact live tool contracts could not be retrieved in the creation environment and have not been tested. Inspect the public catalog endpoints before spending:

- https://treg.to/catalog/endpoints/treg.web.search (POST JSON q (confirmed by API validation response))
- https://treg.to/catalog/endpoints/treg.web.extract (expected POST url)
- https://treg.to/catalog/endpoints/treg.people.search (expected POST domain and limit)
- https://treg.to/catalog/search?q=company%20enrichment (choose a domain-based company tool)

Set TREG_COMPANY_TOOL to the confirmed ID and adjust the small request dictionaries in `treg_tools.py` if the catalog differs. The default company ID is provisional. Run `python check_catalog.py` to print the contracts. If tools return 402, check balance and pricing rather than blindly raising limits. Test one well-known company before recording. Live research may incur Claude API charges separately. Treg defaults to a $0.20 per-run reservation budget across at most four calls; provider settlement can differ, and timeouts can have unknown charges. Inspect dashboard for authoritative spend. Do not expose the backend publicly: no authentication or rate limiting is included.

## 4. Teach the project in order
1. `treg_tools.py` — single token, four tools, cost headers.
2. `guardrails.py` — validate input, reduce contact data.
3. `graph.py` — shared state, specialist functions and supervisor routing.
4. `main.py` — FastAPI request and endpoint.
5. `templates/index.html`, `static/style.css`, `static/script.js` — browser interface, fetch and download.
6. Switch demo off and show the live result plus call log.

## Limitations
The supervisor is deterministic rather than LLM-driven, to make routing predictable. The website selection is evidence-assisted, not a guarantee of company identity. Citation validation checks identifiers, not factual entailment; users should review evidence. Source URLs from search are in the evidence payload; company/people providers may not supply URLs. Contact field filtering is best effort. The app does not send sales messages. No automatic retry after timeout. Demo is not evidence about the named company.

Official docs: https://treg.to/llms.txt · https://treg.to/integrate.md · https://treg.to/skill.md

## HTTP 422 troubleshooting (revision)
Run `python diagnose.py` to print the public catalog schemas without paid calls.
Run the server in a terminal and inspect the detailed error printed there. Do not share API keys or sensitive details. Set TREG_SEARCH_BODY and TREG_SEARCH_METHOD in .env to match the catalog (q is confirmed by the API validation response; live success is not yet tested). Equivalent SCRAPE, COMPANY and PEOPLE settings are supported. Restart the server. Unless COMPANY_TOOL is configured, company intelligence uses web search rather than a dedicated enrichment provider. This revision is not live API verified.

## People search fix
Treg's live validation response confirms the identity field is `company_domain`. Replace any old TREG_PEOPLE_BODY override in your .env with `TREG_PEOPLE_BODY='{"company_domain":"{company_domain}"}'` and use POST. Restart the server. Live people search success still needs testing.
