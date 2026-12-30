// AniForge Public Web Studio Client — Real API Integration
(function () {
  const state = {
    token: localStorage.getItem('aniforge_token') || null,
    user: null,
    authMode: 'login',
    activeProjectId: null,
    pollTimer: null,
  };

  const $ = id => document.getElementById(id);

  async function api(path, opts = {}) {
    const headers = Object.assign({}, opts.headers || {});
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.json);
    }
    const res = await fetch(path, Object.assign({}, opts, { headers }));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function showView(name) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    const el = $(`view-${name}`);
    if (el) el.classList.add('active');
    const nav = document.querySelector(`.nav-item[data-view="${name}"]`);
    if (nav) nav.classList.add('active');
    if (name === 'dashboard') loadDashboard();
    if (name === 'projects') loadProjects();
    if (name === 'downloads') loadAppInfo();
    if (name === 'admin') loadAdmin();
    if (name !== 'detail') stopPolling();
  }

  function setAuthMode(mode) {
    state.authMode = mode;
    $('tabLogin').classList.toggle('active', mode === 'login');
    $('tabRegister').classList.toggle('active', mode === 'register');
    $('nameField').classList.toggle('hidden', mode === 'login');
    $('authSubmit').textContent = mode === 'login' ? 'Sign In to Studio' : 'Create AniForge Account';
    $('authError').classList.add('hidden');
  }

  function badgeHtml(status) {
    const s = String(status || 'DRAFT').toLowerCase();
    const cls = s === 'exported' ? 'exported' : (s === 'failed' ? 'failed' : (s === 'running' || s === 'queued' ? 'running' : ''));
    return `<span class="badge ${cls}">${status}</span>`;
  }

  function renderProjectCards(container, projects) {
    if (!projects.length) {
      container.innerHTML = `<p class="muted">No projects yet. Click <strong>+ Create Animation</strong> to build your first cartoon MP4.</p>`;
      return;
    }
    container.innerHTML = projects.map(p => `
      <div class="proj-card" data-pid="${p.id}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div class="proj-title">${escapeHtml(p.title)}</div>
          ${badgeHtml(p.status)}
        </div>
        <div class="muted small">${p.aspectRatio} • ${p.quality} • ${p.style}</div>
        <div class="muted small" style="margin-top:6px;">${p.characterCount} chars • ${p.sceneCount} scenes${p.voiceFilename ? ' • Voice ✓' : ''}</div>
      </div>
    `).join('');
    container.querySelectorAll('.proj-card').forEach(card => {
      card.addEventListener('click', () => openProject(Number(card.dataset.pid)));
    });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function loadDashboard() {
    try {
      const [projRes, rt] = await Promise.all([api('/api/projects'), api('/api/runtime')]);
      const list = projRes.projects || [];
      $('statTotal').textContent = String(list.length);
      $('statExported').textContent = String(list.filter(x => x.status === 'EXPORTED').length);
      $('statEngine').textContent = rt.engineReady ? 'Ready (FFmpeg+CDP)' : 'Missing Tools';
      renderProjectCards($('recentProjectsList'), list.slice(0, 6));
    } catch (e) {
      console.error(e);
    }
  }

  async function loadProjects() {
    const res = await api('/api/projects');
    renderProjectCards($('allProjectsList'), res.projects || []);
  }

  async function createProjectFromForm() {
    const title = $('projTitle').value.trim();
    const scriptText = $('projScript').value.trim();
    if (title.length < 2) throw new Error('Please enter a project title.');
    if (!scriptText) throw new Error('Please enter your complete story or script.');

    const created = await api('/api/projects', {
      method: 'POST',
      json: {
        title,
        scriptText,
        language: $('projLang').value,
        style: $('projStyle').value,
        aspectRatio: $('projRatio').value,
        quality: $('projQuality').value,
        fps: Number($('projFps').value),
        showSubtitles: $('projSubs').checked,
        enableSfx: $('projSfx').checked,
      },
    });
    const pid = created.project.id;

    const vf = $('voiceFile').files[0];
    if (vf) {
      const fd = new FormData();
      fd.append('file', vf);
      await api(`/api/projects/${pid}/upload-voice`, { method: 'POST', body: fd });
    }
    const sf = $('srtFile').files[0];
    if (sf) {
      const fd = new FormData();
      fd.append('file', sf);
      await api(`/api/projects/${pid}/upload-srt`, { method: 'POST', body: fd });
    }
    return pid;
  }

  async function onAnalyze() {
    const fb = $('createFeedback');
    fb.classList.remove('hidden');
    fb.textContent = 'Analyzing story, cast & scenes...';
    try {
      const pid = await createProjectFromForm();
      const res = await api(`/api/projects/${pid}/analyze`, { method: 'POST' });
      fb.textContent = `Saved project #${pid}. Detected ${res.characters.length} character(s) and ${res.sceneCount} scene(s). QC passed: ${res.qc.passed}`;
      const box = $('analysisPreview');
      box.classList.remove('hidden');
      box.innerHTML = `<strong>Cast (${res.characters.length}):</strong> ${res.characters.map(c => `${escapeHtml(c.name)} (${c.role})`).join(', ')}<br/>` +
        `<strong>Primary Location:</strong> ${res.analysis.primaryLocation} • <strong>Style:</strong> ${res.analysis.inferredStyle}<br/>` +
        `<strong>Props:</strong> ${(res.analysis.props || []).join(', ') || 'auto'}`;
    } catch (e) {
      fb.textContent = `Error: ${e.message}`;
    }
  }

  async function onGenerate() {
    const fb = $('createFeedback');
    fb.classList.remove('hidden');
    fb.textContent = 'Uploading story & voice, queuing animation job...';
    try {
      const pid = await createProjectFromForm();
      await api(`/api/projects/${pid}/generate`, { method: 'POST' });
      fb.textContent = 'Job queued! Opening project monitor...';
      await openProject(pid);
    } catch (e) {
      fb.textContent = `Error: ${e.message}`;
    }
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  async function openProject(pid) {
    state.activeProjectId = pid;
    showView('detail');
    await refreshProjectDetail(pid);
  }

  async function refreshProjectDetail(pid) {
    const res = await api(`/api/projects/${pid}`);
    const p = res.project;
    $('detailTitle').textContent = p.title;
    $('detailMeta').textContent = `${p.aspectRatio} • ${p.quality} • ${p.fps}fps • ${p.style} • ${p.status}${p.voiceFilename ? ` • Voice: ${p.voiceFilename} (${p.voiceDuration}s)` : ' • No voice uploaded'}`;

    // Cast cards
    const chars = res.characters || [];
    $('castList').innerHTML = chars.length
      ? chars.map(c => `
          <div class="cast-card">
            <strong>${escapeHtml(c.name)}</strong>
            <div class="muted small">${c.role} • ${c.bodyType} • ${c.hairStyle}</div>
            <div class="swatch-row">
              <span class="swatch" style="background:${c.skinColor}" title="Skin"></span>
              <span class="swatch" style="background:${c.outfitColor}" title="Outfit"></span>
              <span class="swatch" style="background:${c.accentColor}" title="Accent"></span>
            </div>
          </div>
        `).join('')
      : `<p class="muted small">Characters appear after analysis or generation.</p>`;

    const tokQ = `?token=${encodeURIComponent(state.token || '')}`;
    if (p.hasVideo) {
      const vUrl = `/api/projects/${p.id}/video${tokQ}`;
      $('videoArea').innerHTML = `<video controls src="${vUrl}"></video>`;
      $('downloadActions').classList.remove('hidden');
      $('linkDownloadMp4').href = `${vUrl}&download=1`;
      $('linkDownloadJson').href = `/api/projects/${p.id}/scene-package${tokQ}&download=1`;
    } else {
      $('videoArea').innerHTML = `<p class="muted">No rendered MP4 yet.</p>`;
      $('downloadActions').classList.add('hidden');
    }

    if (p.hasBoard) {
      $('boardArea').innerHTML = `<img src="/api/projects/${p.id}/board${tokQ}" alt="Storyboard sheet" />`;
    } else {
      $('boardArea').innerHTML = `<p class="muted small">Storyboard sheet will appear after render.</p>`;
    }

    if (p.validation) {
      const qc = p.validation;
      $('qcArea').innerHTML = `<strong>QC Validation:</strong> ${qc.passed ? 'PASSED ✓' : 'ISSUES FOUND'} • ${qc.characterCount} chars • ${qc.sceneCount} scenes • ${qc.repairCount} auto-repairs`;
    } else {
      $('qcArea').innerHTML = '';
    }

    if (p.latestJobId) {
      await pollJobOnce(p.latestJobId, pid);
      startPolling(p.latestJobId, pid);
    } else {
      $('jobProgressCard').classList.add('hidden');
    }
  }

  async function pollJobOnce(jobId, pid) {
    try {
      const res = await api(`/api/jobs/${jobId}`);
      const j = res.job;
      $('jobProgressCard').classList.remove('hidden');
      $('jobStage').textContent = `${j.stage} (${j.status})`;
      $('jobPct').textContent = `${j.progress}%`;
      $('jobBar').style.width = `${j.progress}%`;
      $('jobMessage').textContent = j.error ? `Error: ${j.error}` : j.message;
      $('jobLogs').textContent = (res.logs || []).map(l => `[${l.level}] ${l.stage}: ${l.message}`).join('\n');
      if (j.status === 'COMPLETED' || j.status === 'FAILED') {
        stopPolling();
        if (j.status === 'COMPLETED' && state.activeProjectId === pid) {
          const fresh = await api(`/api/projects/${pid}`);
          if (fresh.project.hasVideo) {
            const tokQ = `?token=${encodeURIComponent(state.token || '')}`;
            $('videoArea').innerHTML = `<video controls src="/api/projects/${pid}/video${tokQ}"></video>`;
            $('downloadActions').classList.remove('hidden');
            $('linkDownloadMp4').href = `/api/projects/${pid}/video${tokQ}&download=1`;
            $('linkDownloadJson').href = `/api/projects/${pid}/scene-package${tokQ}&download=1`;
            $('boardArea').innerHTML = `<img src="/api/projects/${pid}/board${tokQ}" alt="Storyboard sheet" />`;
          }
        }
      }
    } catch {}
  }

  function startPolling(jobId, pid) {
    stopPolling();
    state.pollTimer = setInterval(() => pollJobOnce(jobId, pid), 1500);
  }

  async function loadAppInfo() {
    const info = await api('/api/app-info');
    $('apkStatusText').textContent = info.apkAvailable
      ? `Release APK ready: ${info.apkFilename}`
      : 'Signed Android release APK is not yet published on this server. Build requires JDK + signing keystore (see deploy/README_DEPLOY.md).';
    $('privacyText').textContent = info.processingDisclosure;
  }

  async function loadAdmin() {
    if (!state.user || state.user.role !== 'owner') return;
    const [ov, usr, jobs, st, logs] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/users'),
      api('/api/admin/jobs'),
      api('/api/admin/settings'),
      api('/api/admin/logs'),
    ]);
    $('adminStats').innerHTML = `
      <div class="stat-card"><span class="stat-label">Registered Users</span><strong>${ov.usersCount}</strong></div>
      <div class="stat-card"><span class="stat-label">Total Projects</span><strong>${ov.projectsCount}</strong></div>
      <div class="stat-card"><span class="stat-label">Queue Depth</span><strong>${ov.queueSize}</strong></div>
      <div class="stat-card"><span class="stat-label">Completed Jobs</span><strong>${ov.jobsByStatus?.COMPLETED || 0}</strong></div>
    `;
    $('adminUsers').innerHTML = `<table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead><tbody>` +
      (usr.users || []).map(u => `<tr><td>${escapeHtml(u.name)}</td><td>${escapeHtml(u.email)}</td><td>${u.role}</td><td>${u.is_active ? 'Active' : 'Disabled'}</td></tr>`).join('') +
      `</tbody></table>`;
    $('adminJobs').innerHTML = `<table><thead><tr><th>Job ID</th><th>Project</th><th>Stage</th><th>Progress</th><th>Status</th></tr></thead><tbody>` +
      (jobs.jobs || []).slice(0, 20).map(j => `<tr><td>${j.id}</td><td>#${j.projectId}</td><td>${escapeHtml(j.stage)}</td><td>${j.progress}%</td><td>${badgeHtml(j.status)}</td></tr>`).join('') +
      `</tbody></table>`;
    const ai = (st.settings && st.settings.aiServices) || {};
    $('aiBaseUrl').value = ai.baseUrl || 'https://generativelanguage.googleapis.com/v1beta/openai';
    $('aiModel').value = ai.model || 'gemini-2.0-flash';
    $('aiEnabled').checked = Boolean(ai.externalLlmEnabled);
    $('aiApiKey').value = '';
    $('aiStatusMsg').textContent = ai.apiKeyConfigured
      ? `API key saved (${ai.apiKeyMasked}).`
      : 'No external AI key set — using built-in 38-world local story engine (100% free).';
    $('adminSettings').innerHTML = `<pre class="log-box">${escapeHtml(JSON.stringify(st.settings, null, 2))}</pre>`;
    $('adminLogs').textContent = (logs.jobLogs || []).slice(0, 30).map(l => `[${l.level}] ${l.job_id} ${l.stage}: ${l.message}`).join('\n');
    const origin = window.location.origin;
    $('shareLinkBox').value = origin;
    const isLocal = origin.includes('127.0.0.1') || origin.includes('localhost');
    $('shareLinkHint').textContent = isLocal
      ? 'This is a local-only address on your PC. To share with others worldwide, deploy via Render/Railway (render.yaml) or use Start-Public-Share.bat.'
      : 'Public studio link active! Send this URL so others can sign up, log in, and create their own animations.';
  }

  function enterApp(user) {
    state.user = user;
    $('authView').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    $('userName').textContent = user.name;
    $('userRole').textContent = user.role;
    $('userAvatar').textContent = (user.name || 'U').charAt(0).toUpperCase();
    $('navAdmin').classList.toggle('hidden', user.role !== 'owner');
    showView('dashboard');
  }

  function exitApp() {
    stopPolling();
    state.token = null;
    state.user = null;
    localStorage.removeItem('aniforge_token');
    $('appShell').classList.add('hidden');
    $('authView').classList.remove('hidden');
  }

  async function init() {
    // Wire events
    $('tabLogin').onclick = () => setAuthMode('login');
    $('tabRegister').onclick = () => setAuthMode('register');
    $('authForm').onsubmit = async (e) => {
      e.preventDefault();
      $('authError').classList.add('hidden');
      try {
        const endpoint = state.authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
        const payload = { email: $('authEmail').value.trim(), password: $('authPassword').value };
        if (state.authMode === 'register') payload.name = $('authName').value.trim();
        const res = await api(endpoint, { method: 'POST', json: payload });
        state.token = res.token;
        localStorage.setItem('aniforge_token', res.token);
        enterApp(res.user);
      } catch (err) {
        $('authError').textContent = err.message;
        $('authError').classList.remove('hidden');
      }
    };
    $('btnLogout').onclick = async () => {
      try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
      exitApp();
    };
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.onclick = () => showView(btn.dataset.view);
    });
    $('btnNewQuick').onclick = () => showView('create');
    $('btnAnalyze').onclick = onAnalyze;
    $('btnGenerate').onclick = onGenerate;
    $('btnRefreshProjects').onclick = loadProjects;
    $('btnRefreshAdmin').onclick = loadAdmin;
    $('btnCopyShareLink').onclick = async () => {
      const box = $('shareLinkBox');
      try {
        await navigator.clipboard.writeText(box.value);
        $('btnCopyShareLink').textContent = 'Copied ✓';
        setTimeout(() => { $('btnCopyShareLink').textContent = 'Copy Link'; }, 1500);
      } catch {
        box.select();
        document.execCommand('copy');
      }
    };
    $('btnSaveAi').onclick = async () => {
      try {
        const payload = {
          baseUrl: $('aiBaseUrl').value.trim(),
          model: $('aiModel').value.trim(),
          externalLlmEnabled: $('aiEnabled').checked,
        };
        const k = $('aiApiKey').value.trim();
        if (k) payload.apiKey = k;
        await api('/api/admin/settings/aiServices', { method: 'PATCH', json: payload });
        $('aiStatusMsg').textContent = 'AI Story Director config saved securely on server!';
        loadAdmin();
      } catch (e) {
        $('aiStatusMsg').textContent = `Error: ${e.message}`;
      }
    };
    $('btnBackProjects').onclick = () => showView('projects');
    $('btnRegenerate').onclick = async () => {
      if (!state.activeProjectId) return;
      await api(`/api/projects/${state.activeProjectId}/generate`, { method: 'POST' });
      await refreshProjectDetail(state.activeProjectId);
    };
    $('btnDeleteProject').onclick = async () => {
      if (!state.activeProjectId || !confirm('Delete this project and its rendered files?')) return;
      await api(`/api/projects/${state.activeProjectId}`, { method: 'DELETE' });
      showView('projects');
    };

    if (state.token) {
      try {
        const me = await api('/api/auth/me');
        enterApp(me.user);
        return;
      } catch {
        exitApp();
        return;
      }
    }
    exitApp();
  }

  init();
})();
