import os
from pathlib import Path
from fastapi import Request
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from graph import run_research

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

@app.post('/research')
def research(request: ResearchRequest):
    demo = os.getenv('DEMO_MODE','true').lower()=='true'
    if not demo and not all(os.getenv(k) for k in ('TREG_API_KEY','ANTHROPIC_API_KEY')):
        raise HTTPException(503,'Configure both API keys in .env')
    try:
        return run_research(request.company_name,demo)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None
