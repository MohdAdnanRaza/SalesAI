import json
import os
from pathlib import Path
from fastapi import Request
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from graph import run_research, stream_research
from guardrails import valid_company

app = FastAPI(title='SalesIntel AI')
BASE = Path(__file__).resolve().parent
app.mount('/static', StaticFiles(directory=BASE / 'static'), name='static')
templates = Jinja2Templates(directory=BASE / 'templates')

@app.get('/')
def home(request: Request):
    return templates.TemplateResponse(request=request, name='index.html')

class ResearchRequest(BaseModel):
    company_name: str = Field(min_length=2,max_length=100)

@app.get('/health')
def health():
    return {'status':'ok','demo':os.getenv('DEMO_MODE','true').lower()=='true'}

def check_config():
    """Return demo flag; refuse live mode if keys are missing."""
    demo = os.getenv('DEMO_MODE','true').lower()=='true'
    if not demo and not all(os.getenv(k) for k in ('TREG_API_KEY','ANTHROPIC_API_KEY')):
        raise HTTPException(503,'Configure both API keys in .env')
    return demo

@app.post('/research')
def research(request: ResearchRequest):
    demo = check_config()
    try:
        return run_research(request.company_name,demo)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None

@app.post('/research/stream')
def research_stream(request: ResearchRequest):
    """Same research, but sends one JSON line per finished agent (NDJSON) for live progress."""
    demo = check_config()
    try:
        name = valid_company(request.company_name)   # validate BEFORE streaming starts
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None

    def events():
        try:
            for event in stream_research(name, demo):
                yield json.dumps(event, ensure_ascii=False, default=str) + '\n'
        except Exception as exc:
            print(f'Research stream failed: {type(exc).__name__}: {exc}', flush=True)
            yield json.dumps({'type':'error','detail':'Research failed; see server terminal for details.'}) + '\n'

    return StreamingResponse(events(), media_type='application/x-ndjson')
