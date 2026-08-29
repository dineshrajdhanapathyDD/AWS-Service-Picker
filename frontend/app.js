/* ============================================================
   AWS Service Picker — frontend app logic (vanilla JS)
   Handles navigation, API calls, rendering, Why-Not, projects,
   and architecture review. No framework, no build step.
   ============================================================ */

(function () {
  'use strict';

  const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_BASE) || '';
  const DEMO_PROMPT =
    (window.APP_CONFIG && window.APP_CONFIG.DEMO_PROMPT) ||
    'I want to build an AI application where students upload resumes and receive personalized career suggestions.';

  // Holds the most recent analysis so Results/Save/Why-Not can use it.
  let currentAnalysis = null;
  let currentProjectId = null;

  // ---- tiny DOM helpers ----
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  const escapeHtml = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  // ---- navigation ----
  const VIEW_TITLES = {
    home: 'Home',
    picker: 'Service Picker',
    results: 'Results',
    projects: 'My Projects',
    review: 'Architecture Review',
  };

  function showView(name) {
    $$('.view').forEach((v) => v.classList.remove('active'));
    const view = $('#view-' + name);
    if (view) view.classList.add('active');
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    $('#topbarTitle').textContent = VIEW_TITLES[name] || '';
    $('#sidebar').classList.remove('open');
    window.scrollTo(0, 0);
    if (name === 'projects') loadProjects();
  }

  // ---- loading / toast ----
  function setLoading(on, text) {
    const overlay = $('#loading');
    if (text) $('#loadingText').textContent = text;
    overlay.classList.toggle('hidden', !on);
  }
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
  }
  function setEngineBadge(engine, fallback) {
    const text = $('#engineText');
    const dot = $('#engineBadge .dot');
    if (engine === 'bedrock') {
      text.textContent = 'Bedrock (Nova)';
      dot.style.background = 'var(--green)';
    } else if (engine === 'local') {
      text.textContent = fallback ? 'offline (fallback)' : 'offline engine';
      dot.style.background = 'var(--accent)';
    } else {
      text.textContent = 'ready';
      dot.style.background = 'var(--green)';
    }
  }

  // ---- API layer ----
  async function api(path, options) {
    const res = await fetch(API_BASE + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      /* non-JSON response */
    }
    if (!res.ok) {
      const message = (data && data.message) || `Request failed (${res.status}).`;
      const err = new Error(message);
      err.status = res.status;
      err.retryable = data && data.retryable;
      throw err;
    }
    return data;
  }

  // ---- analyze flow ----
  async function runAnalysis(problem, forceLocal) {
    if (!problem || problem.trim().length < 8) {
      showError('#pickerError', 'Please describe your project in a bit more detail.');
      return;
    }
    hideError('#pickerError');
    setLoading(true, 'Analyzing your problem…');
    try {
      const data = await api('/api/analyze', {
        method: 'POST',
        body: JSON.stringify({ problem: problem.trim(), forceLocal: !!forceLocal }),
      });
      currentAnalysis = data;
      currentProjectId = null;
      renderResults(data);
      setEngineBadge(data.engine, data.fallback);
      resetSaveButton();
      showView('results');
      if (data.fallback) {
        toast('Bedrock was unavailable, showed offline results.');
      }
    } catch (err) {
      const hint = err.retryable ? ' You can retry in a moment.' : '';
      showError('#pickerError', err.message + hint);
      showView('picker');
    } finally {
      setLoading(false);
    }
  }

  // ---- render results ----
  function renderResults(data) {
    $('#resultsEmpty').classList.add('hidden');
    $('#resultsContent').classList.remove('hidden');
    $('#resultProblem').textContent = data.problem || '';
    $('#resultSummary').textContent = data.summary || '';

    // recommendations
    const recList = $('#recList');
    recList.innerHTML = '';
    (data.recommendations || []).forEach((r) => {
      const card = el('div', 'rec-card');
      const cat = (r.category || 'compute').toLowerCase();
      const match = Math.max(0, Math.min(100, Number(r.match) || 0));
      card.innerHTML = `
        <div class="rec-top">
          <span class="rec-name">${escapeHtml(r.service)}</span>
          <span class="rec-cat cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>
        </div>
        <div class="rec-purpose">${escapeHtml(r.purpose || '')}</div>
        <div class="rec-why"><strong>Why:</strong> ${escapeHtml(r.why || '')}</div>
        <div class="rec-meta">
          <span><span class="match-bar"><span class="match-fill" style="width:${match}%"></span></span> <strong>${match}%</strong> match</span>
          ${r.alternative ? `<span>Alt: <strong>${escapeHtml(r.alternative)}</strong></span>` : ''}
          <button class="btn-whynot" data-service="${escapeHtml(r.service)}" data-alt="${escapeHtml(r.alternative || '')}">Why not ${escapeHtml(r.alternative || 'an alternative')}?</button>
        </div>
        ${r.tradeoff ? `<div class="rec-why" style="margin-top:8px"><strong>Tradeoff:</strong> ${escapeHtml(r.tradeoff)}</div>` : ''}
      `;
      recList.appendChild(card);
    });

    // wire why-not buttons
    $$('.btn-whynot').forEach((b) => {
      b.addEventListener('click', () =>
        openWhyNot(b.dataset.service, b.dataset.alt)
      );
    });

    // architecture
    $('#archAscii').textContent = (data.architecture && data.architecture.ascii) || '';
    $('#archDesc').textContent = (data.architecture && data.architecture.description) || '';

    // checklist
    const checklist = $('#checklist');
    checklist.innerHTML = '';
    (data.checklist || []).forEach((c, i) => {
      const li = el('li', c.done ? 'done' : '');
      li.textContent = c.text || c;
      li.addEventListener('click', () => li.classList.toggle('done'));
      checklist.appendChild(li);
    });

    // requirements
    const reqList = $('#reqList');
    reqList.innerHTML = '';
    (data.requirements || []).forEach((rq) => {
      const chip = el('div', 'req-chip');
      chip.innerHTML = `
        <div class="req-type">${escapeHtml(rq.type || '')}</div>
        <div class="req-need">${escapeHtml(rq.need || '')}</div>
        <div class="req-detail">${escapeHtml(rq.detail || '')}</div>`;
      reqList.appendChild(chip);
    });
  }

  // ---- Why Not modal ----
  let whyNotContext = { service: '', alt: '' };
  function openWhyNot(service, alt) {
    whyNotContext = { service: service, alt: alt || '' };
    $('#whyNotTitle').textContent = `Why ${service} and not…?`;
    $('#whyNotAlt').value = alt || '';
    $('#whyNotAnswer').classList.add('hidden');
    $('#whyNotAnswer').innerHTML = '';
    $('#whyNotModal').classList.remove('hidden');
  }
  function closeWhyNot() {
    $('#whyNotModal').classList.add('hidden');
  }
  async function askWhyNot() {
    const alternative = $('#whyNotAlt').value.trim();
    if (!alternative) {
      toast('Enter an alternative service to compare.');
      return;
    }
    const forceLocal = $('#forceLocal').checked;
    setLoading(true, 'Comparing the tradeoffs…');
    try {
      const data = await api('/api/why-not', {
        method: 'POST',
        body: JSON.stringify({
          chosen: whyNotContext.service,
          alternative,
          context: currentAnalysis ? currentAnalysis.problem : '',
          forceLocal,
        }),
      });
      const answer = $('#whyNotAnswer');
      answer.innerHTML = `
        <p><strong>Why ${escapeHtml(data.chosen)}:</strong> ${escapeHtml(data.explanation)}</p>
        <p><strong>When ${escapeHtml(data.alternative)} is better:</strong> ${escapeHtml(data.whenBetter)}</p>`;
      answer.classList.remove('hidden');
    } catch (err) {
      const answer = $('#whyNotAnswer');
      answer.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
      answer.classList.remove('hidden');
    } finally {
      setLoading(false);
    }
  }

  // ---- save project ----
  function resetSaveButton() {
    const btn = $('#saveProjectBtn');
    btn.classList.remove('saved');
    btn.textContent = '❏ Save project';
  }
  async function saveProject() {
    if (!currentAnalysis) return;
    const suggested =
      (currentAnalysis.problem || 'Untitled project').slice(0, 40) +
      (currentAnalysis.problem && currentAnalysis.problem.length > 40 ? '…' : '');
    const name = window.prompt('Name this project:', suggested);
    if (name === null) return; // cancelled
    setLoading(true, 'Saving project…');
    try {
      const payload = {
        projectId: currentProjectId || undefined,
        name: name || 'Untitled project',
        problem: currentAnalysis.problem,
        requirements: currentAnalysis.requirements,
        recommendations: currentAnalysis.recommendations,
        architecture: currentAnalysis.architecture,
        checklist: currentAnalysis.checklist,
        summary: currentAnalysis.summary,
        engine: currentAnalysis.engine,
      };
      const data = await api('/api/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      currentProjectId = data.project.projectId;
      const btn = $('#saveProjectBtn');
      btn.textContent = '✓ Saved';
      btn.classList.add('saved');
      toast('Project saved.');
    } catch (err) {
      toast('Could not save: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  // ---- projects list ----
  async function loadProjects() {
    const list = $('#projectsList');
    list.innerHTML = '<p class="muted small">Loading…</p>';
    try {
      const data = await api('/api/projects', { method: 'GET' });
      const projects = data.projects || [];
      if (projects.length === 0) {
        list.innerHTML =
          '<p class="muted">No saved projects yet. Run an analysis and click "Save project".</p>';
        return;
      }
      list.innerHTML = '';
      projects.forEach((p) => {
        const card = el('div', 'project-card');
        const date = p.createdAt ? new Date(p.createdAt).toLocaleString() : '';
        card.innerHTML = `
          <div class="project-name">${escapeHtml(p.name)}</div>
          <div class="project-problem">${escapeHtml(p.problem || '')}</div>
          <div class="project-date">${escapeHtml(date)} · ${escapeHtml(p.engine || '')}</div>`;
        card.addEventListener('click', () => openProject(p.projectId));
        list.appendChild(card);
      });
    } catch (err) {
      list.innerHTML = `<p class="alert error">${escapeHtml(err.message)}</p>`;
    }
  }

  async function openProject(id) {
    setLoading(true, 'Opening project…');
    try {
      const data = await api('/api/projects/' + encodeURIComponent(id), { method: 'GET' });
      const p = data.project;
      currentAnalysis = {
        problem: p.problem,
        summary: p.summary,
        requirements: p.requirements,
        recommendations: p.recommendations,
        architecture: p.architecture,
        checklist: p.checklist,
        engine: p.engine,
      };
      currentProjectId = p.projectId;
      renderResults(currentAnalysis);
      setEngineBadge(p.engine);
      const btn = $('#saveProjectBtn');
      btn.textContent = '❏ Save changes';
      btn.classList.remove('saved');
      showView('results');
    } catch (err) {
      toast('Could not open project: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  // ---- architecture review ----
  async function runReview(description, forceLocal) {
    if (!description || description.trim().length < 8) {
      showError('#reviewError', 'Please describe your architecture in a bit more detail.');
      return;
    }
    hideError('#reviewError');
    setLoading(true, 'Reviewing your architecture…');
    try {
      const data = await api('/api/review', {
        method: 'POST',
        body: JSON.stringify({ description: description.trim(), forceLocal: !!forceLocal }),
      });
      renderReview(data);
      setEngineBadge(data.engine, data.fallback);
    } catch (err) {
      showError('#reviewError', err.message);
    } finally {
      setLoading(false);
    }
  }

  const REVIEW_SECTIONS = [
    { key: 'unnecessary', label: 'Unnecessary services', cls: 'unnecessary' },
    { key: 'missing', label: 'Missing services', cls: 'missing' },
    { key: 'security', label: 'Security concerns', cls: 'security' },
    { key: 'scalability', label: 'Scalability concerns', cls: 'scalability' },
    { key: 'cost', label: 'Cost considerations', cls: 'cost' },
    { key: 'alternatives', label: 'Better alternatives', cls: 'alternatives' },
  ];
  function renderReview(data) {
    const box = $('#reviewResults');
    box.classList.remove('hidden');
    let html = '';
    if (data.summary) html += `<div class="summary-card">${escapeHtml(data.summary)}</div>`;
    const findings = data.findings || {};
    REVIEW_SECTIONS.forEach((s) => {
      const items = findings[s.key] || [];
      if (!items.length) return;
      html += `<div class="findings-section ${s.cls}"><h4>${s.label}</h4>`;
      items.forEach((it) => {
        html += `<div class="finding-item">${escapeHtml(it)}</div>`;
      });
      html += '</div>';
    });
    box.innerHTML = html || '<p class="muted">No findings returned.</p>';
  }

  // ---- error helpers ----
  function showError(sel, msg) {
    const n = $(sel);
    n.textContent = msg;
    n.classList.remove('hidden');
  }
  function hideError(sel) {
    $(sel).classList.add('hidden');
  }

  // ---- wire up events ----
  function init() {
    // nav
    $$('.nav-item').forEach((b) =>
      b.addEventListener('click', () => showView(b.dataset.view))
    );
    $('#hamburger').addEventListener('click', () =>
      $('#sidebar').classList.toggle('open')
    );
    $$('[data-go]').forEach((b) =>
      b.addEventListener('click', () => showView(b.dataset.go))
    );

    // home
    $('#heroStart').addEventListener('click', () => showView('picker'));
    $('#heroDemo').addEventListener('click', () => {
      $('#problemInput').value = DEMO_PROMPT;
      showView('picker');
      runAnalysis(DEMO_PROMPT, $('#forceLocal').checked);
    });
    $('#newAnalysisBtn').addEventListener('click', () => {
      $('#problemInput').value = '';
      showView('picker');
    });

    // examples
    $$('.chip[data-example]').forEach((c) =>
      c.addEventListener('click', () => {
        $('#problemInput').value = c.dataset.example;
        $('#problemInput').focus();
      })
    );

    // picker
    $('#analyzeBtn').addEventListener('click', () =>
      runAnalysis($('#problemInput').value, $('#forceLocal').checked)
    );
    $('#demoBtn').addEventListener('click', () => {
      $('#problemInput').value = DEMO_PROMPT;
      runAnalysis(DEMO_PROMPT, $('#forceLocal').checked);
    });

    // results
    $('#saveProjectBtn').addEventListener('click', saveProject);
    $('#reanalyzeBtn').addEventListener('click', () => {
      if (currentAnalysis) {
        $('#problemInput').value = currentAnalysis.problem || '';
        showView('picker');
      }
    });

    // projects
    $('#refreshProjects').addEventListener('click', loadProjects);

    // review
    $('#reviewBtn').addEventListener('click', () =>
      runReview($('#reviewInput').value, $('#reviewForceLocal').checked)
    );

    // why-not modal
    $('#whyNotClose').addEventListener('click', closeWhyNot);
    $('#whyNotAsk').addEventListener('click', askWhyNot);
    $('#whyNotModal').addEventListener('click', (e) => {
      if (e.target === $('#whyNotModal')) closeWhyNot();
    });

    // health check to set initial engine badge
    api('/api/health', { method: 'GET' })
      .then((h) => {
        if (h && h.bedrock) setEngineBadge('bedrock');
        else setEngineBadge('local');
      })
      .catch(() => setEngineBadge());
  }

  document.addEventListener('DOMContentLoaded', init);
})();
