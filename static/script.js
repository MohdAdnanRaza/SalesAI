// All requests use the same FastAPI server. No API keys reach the browser.
const $ = id => document.getElementById(id);
const STAGES = ['web', 'company', 'people', 'writer'];
let result = null;
let timer = null;
let startedAt = 0;

/* ---------- Backend status ---------- */
async function checkHealth() {
    try {
        const response = await fetch('/health');
        if (!response.ok) throw new Error();
        const data = await response.json();
        $('mode').textContent = data.demo ? 'Demo mode' : 'Live';
        $('mode').className = 'pill ' + (data.demo ? 'demo' : 'live');
        $('submit').disabled = false;
    } catch {
        $('mode').textContent = 'Backend offline';
        $('mode').className = 'pill down';
    }
}

/* ---------- Pipeline progress ---------- */
function setStage(agent, state, label) {
    const card = document.querySelector(`[data-agent="${agent}"]`);
    card.classList.remove('running', 'done', 'warn');
    if (state) card.classList.add(state);
    card.querySelector('.state').textContent = label;
}
function setProgress(doneCount) {
    $('progress-bar').style.width = `${(doneCount / STAGES.length) * 100}%`;
}
function seconds() { return ((Date.now() - startedAt) / 1000).toFixed(1); }

/* ---------- Report rendering ---------- */
function renderReport(markdown) {
    const el = $('panel-report');
    if (window.marked && window.DOMPurify) {
        // Turn citations like [3] into links that jump to evidence #3.
        const linked = markdown.replace(/\[(\d+)\]/g, '<a class="cite" href="#ev-$1" data-cite="$1">$1</a>');
        el.innerHTML = DOMPurify.sanitize(marked.parse(linked));   // sanitised: AI output is untrusted
    } else {
        el.textContent = markdown;   // fallback if the CDN scripts did not load
        el.style.whiteSpace = 'pre-wrap';
    }
}

function renderEvidence(rows) {
    const panel = $('panel-evidence');
    panel.replaceChildren();
    if (!rows.length) { panel.innerHTML = '<p class="empty">No evidence collected.</p>'; return; }
    for (const row of rows) {
        const details = document.createElement('details');
        details.className = 'evidence';
        details.id = `ev-${row.id}`;
        const summary = document.createElement('summary');
        const badge = document.createElement('span');
        badge.className = 'cite'; badge.textContent = row.id;
        const src = document.createElement('span');
        src.textContent = row.source;
        summary.append(badge, src);
        const pre = document.createElement('pre');
        pre.textContent = JSON.stringify(row.data, null, 2);
        details.append(summary, pre);
        panel.append(details);
    }
    $('ev-count').textContent = rows.length;
}

function renderCalls(calls) {
    const panel = $('panel-calls');
    panel.replaceChildren();
    if (!calls.length) { panel.innerHTML = '<p class="empty">No paid API calls (demo mode).</p>'; return; }
    const table = document.createElement('table');
    table.className = 'calls';
    table.innerHTML = '<thead><tr><th>Tool</th><th>Status</th><th>Cost (USD)</th><th class="hide-sm">Call ID</th></tr></thead>';
    const body = document.createElement('tbody');
    for (const call of calls) {
        const tr = document.createElement('tr');
        const cells = [call.tool, String(call.status), call.cost_micro != null ? `$${(call.cost_micro / 1e6).toFixed(6)}` : '—', call.call_id || '—'];
        cells.forEach((text, i) => {
            const td = document.createElement('td');
            if (i === 3) { td.className = 'hide-sm'; const c = document.createElement('code'); c.textContent = text; td.append(c); }
            else td.textContent = text;
            tr.append(td);
        });
        body.append(tr);
    }
    table.append(body);
    panel.append(table);
}

function showResult(data, elapsed) {
    result = data;
    $('result-title').textContent = data.company;
    const site = $('result-site');
    if (data.website) { site.href = data.website; site.textContent = data.website.replace(/^https:\/\//, '') + ' ↗'; site.hidden = false; }
    else site.hidden = true;
    $('stat-status').textContent = data.status === 'success' ? '✓ Success' : '⚠ Partial';
    $('stat-status').className = data.status === 'success' ? 'ok' : 'partial';
    $('stat-time').textContent = `${elapsed}s`;
    $('stat-sources').textContent = data.evidence.length;
    $('stat-cost').textContent = data.demo ? 'Free (demo)' : `$${Number(data.treg_cost_usd).toFixed(4)}`;

    $('warnings').replaceChildren();
    for (const warning of data.warnings) {
        const p = document.createElement('p'); p.className = 'warning'; p.textContent = '⚠ ' + warning; $('warnings').append(p);
    }
    renderReport(data.report || '');
    renderEvidence(data.evidence);
    renderCalls(data.calls);
    selectTab('report');
    $('results').hidden = false;
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- Tabs ---------- */
function selectTab(name) {
    for (const t of ['report', 'evidence', 'calls']) {
        $(`tab-${t}`).setAttribute('aria-selected', String(t === name));
        $(`panel-${t}`).hidden = t !== name;
    }
}
for (const t of ['report', 'evidence', 'calls']) $(`tab-${t}`).addEventListener('click', () => selectTab(t));

// Clicking a citation [n] in the report opens evidence n.
$('panel-report').addEventListener('click', event => {
    const link = event.target.closest('[data-cite]');
    if (!link) return;
    event.preventDefault();
    const target = $(`ev-${link.dataset.cite}`);
    if (!target) return;
    selectTab('evidence');
    target.open = true;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash');
});

/* ---------- Run research (streamed) ---------- */
async function runResearch(company) {
    $('submit').disabled = true;
    $('submit').querySelector('.btn-label').textContent = 'Researching…';
    $('results').hidden = true; result = null;
    $('status').className = '';
    STAGES.forEach(s => setStage(s, null, 'Queued'));
    setProgress(0);
    setStage('web', 'running', 'Running…');
    startedAt = Date.now();
    timer = setInterval(() => { $('status').textContent = `Agents working… ${seconds()}s`; }, 100);

    let warningCount = 0;
    try {
        const response = await fetch('/research/stream', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ company_name: company }),
        });
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(typeof data.detail === 'string' ? data.detail : 'Research request failed. Check the company name and server logs.');
        }
        // Read newline-delimited JSON events as they arrive.
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '', finalData = null;
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let nl;
            while ((nl = buffer.indexOf('\n')) >= 0) {
                const line = buffer.slice(0, nl).trim();
                buffer = buffer.slice(nl + 1);
                if (!line) continue;
                const event = JSON.parse(line);
                if (event.type === 'stage') {
                    const hadWarning = event.warnings.length > warningCount;
                    warningCount = event.warnings.length;
                    setStage(event.stage, hadWarning ? 'warn' : 'done', hadWarning ? 'Finished with warning' : `Done · ${seconds()}s`);
                    const index = STAGES.indexOf(event.stage);
                    setProgress(index + 1);
                    if (STAGES[index + 1]) setStage(STAGES[index + 1], 'running', 'Running…');
                } else if (event.type === 'result') {
                    finalData = event.data;
                } else if (event.type === 'error') {
                    throw new Error(event.detail);
                }
            }
        }
        if (!finalData) throw new Error('Connection closed before the research finished.');
        clearInterval(timer);
        const elapsed = seconds();
        showResult(finalData, elapsed);
        $('status').textContent = finalData.status === 'partial'
            ? `Finished in ${elapsed}s with warnings. Review the evidence.`
            : `Finished in ${elapsed}s.`;
    } catch (error) {
        clearInterval(timer);
        $('status').className = 'error';
        $('status').textContent = error.message;
        document.querySelectorAll('.stage.running').forEach(card => setStage(card.dataset.agent, 'warn', 'Stopped'));
    } finally {
        $('submit').disabled = false;
        $('submit').querySelector('.btn-label').textContent = 'Research';
    }
}

$('research-form').addEventListener('submit', event => {
    event.preventDefault();
    runResearch($('company').value.trim());
});
document.querySelectorAll('[data-example]').forEach(chip => chip.addEventListener('click', () => {
    if ($('submit').disabled) return;
    $('company').value = chip.dataset.example;
    runResearch(chip.dataset.example);
}));

/* ---------- Copy / download ---------- */
function reportMarkdown() {
    return result.report + '\n\n## Evidence\n' + result.evidence.map(row => `[${row.id}] ${row.source}\n${JSON.stringify(row.data, null, 2)}`).join('\n\n');
}
$('copy').addEventListener('click', async () => {
    if (!result) return;
    try { await navigator.clipboard.writeText(result.report); $('copy').textContent = 'Copied ✓'; }
    catch { $('copy').textContent = 'Copy failed'; }
    setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500);
});
$('download').addEventListener('click', () => {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([reportMarkdown()], { type: 'text/markdown' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${result.company.replace(/[^\w-]+/g, '_')}-sales-brief.md`;
    link.click();
    URL.revokeObjectURL(url);
});

checkHealth();
