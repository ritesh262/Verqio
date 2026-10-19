/* ========================================== */
/* INSCOPE CLIENT SINGLE PAGE APPLICATION (SPA)*/
/* ========================================== */

(function () {
  'use strict';

  // GLOBAL STATE
  const state = {
    user: null,
    currentView: 'landing',
    currentProjectId: null,
    currentProject: null,
    currentScopeToken: null,
    currentCRToken: null,
    wizardStep: 1,
    wizardData: {
      deliverables: ['5-page website design', 'Responsive mobile layout', 'Contact form'],
      included: ['5 custom pages', 'Responsive design', 'Contact form'],
      excluded: ['Copywriting', 'SEO optimization', 'Hosting setup']
    }
  };

  // CURRENCY FORMATTER
  function formatCurrency(val, currency = 'USD') {
    const symbols = { USD: '$', EUR: '€', GBP: '£', CAD: '$', AUD: '$', INR: '₹' };
    const sym = symbols[currency] || '$';
    return `${sym}${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }

  // TOAST NOTIFICATIONS
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerText = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // API FETCH HELPER
  async function apiCall(endpoint, method = 'GET', data = null) {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const token = localStorage.getItem('inscope_session');
    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    if (data) {
      options.body = JSON.stringify(data);
    }

    try {
      const res = await fetch(endpoint, options);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Server error occurred');
      }
      return json;
    } catch (err) {
      console.error('API Error:', err);
      throw err;
    }
  }

  // ROUTER & NAVIGATION
  function navigateTo(path, pushState = true) {
    if (pushState) {
      history.pushState(null, '', path);
    }
    renderRoute(path);
  }

  function renderRoute(path = window.location.pathname) {
    // Hide all views
    document.querySelectorAll('.app-view').forEach(v => v.classList.add('hidden'));

    if (path.startsWith('/scope/')) {
      const token = path.split('/scope/')[1];
      state.currentScopeToken = token;
      showView('view-client-scope');
      loadClientScope(token);
      return;
    }

    if (path.startsWith('/change-request/')) {
      const token = path.split('/change-request/')[1];
      state.currentCRToken = token;
      showView('view-client-change-request');
      loadClientChangeRequest(token);
      return;
    }

    if (path.startsWith('/projects/')) {
      const pId = path.split('/projects/')[1];
      state.currentProjectId = pId;
      showView('view-project-detail');
      loadProjectDetails(pId);
      return;
    }

    if (path === '/dashboard') {
      if (!state.user) {
        navigateTo('/login', false);
        return;
      }
      showView('view-dashboard');
      loadDashboard();
      return;
    }

    if (path === '/login' || path === '/signup') {
      showView('view-auth');
      const isSignup = (path === '/signup');
      document.getElementById('login-form').classList.toggle('hidden', isSignup);
      document.getElementById('signup-form').classList.toggle('hidden', !isSignup);
      return;
    }

    // Default: Landing Page
    showView('view-landing');
  }

  function showView(viewId) {
    state.currentView = viewId;
    const viewEl = document.getElementById(viewId);
    if (viewEl) viewEl.classList.remove('hidden');

    // Toggle Site Header style & Auth nav
    const header = document.getElementById('site-header');
    const isClientPage = (viewId === 'view-client-scope' || viewId === 'view-client-change-request');
    if (isClientPage) {
      header.classList.add('hidden');
    } else {
      header.classList.remove('hidden');
    }

    updateHeaderNav();
  }

  function updateHeaderNav() {
    const landingNav = document.getElementById('landing-nav');
    const authNav = document.getElementById('auth-nav');
    const userDisplayName = document.getElementById('user-display-name');

    if (state.user) {
      landingNav.classList.add('hidden');
      authNav.classList.remove('hidden');
      if (userDisplayName) userDisplayName.innerText = state.user.name || 'Freelancer';
    } else {
      landingNav.classList.remove('hidden');
      authNav.classList.add('hidden');
    }
  }

  // INITIAL AUTH CHECK
  async function initAuth() {
    try {
      const res = await apiCall('/api/auth/me');
      if (res.user) {
        state.user = res.user;
      }
    } catch (e) {
      state.user = null;
    }
    updateHeaderNav();
    renderRoute(window.location.pathname);
  }

  // AUTH HANDLERS
  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-submit-btn');

    try {
      btn.disabled = true;
      btn.innerText = 'Signing in...';
      const res = await apiCall('/api/auth/login', 'POST', { email, password });
      state.user = res.user;
      if (res.token) localStorage.setItem('inscope_session', res.token);
      showToast('Logged in successfully', 'success');
      navigateTo('/dashboard');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerText = 'Sign in';
    }
  });

  document.getElementById('signup-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('signup-name').value;
    const email = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;
    const currency = document.getElementById('signup-currency').value;
    const btn = document.getElementById('signup-submit-btn');

    try {
      btn.disabled = true;
      btn.innerText = 'Creating account...';
      const res = await apiCall('/api/auth/signup', 'POST', { name, email, password, currency });
      state.user = res.user;
      if (res.token) localStorage.setItem('inscope_session', res.token);
      showToast('Account created successfully!', 'success');
      navigateTo('/dashboard');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerText = 'Create account';
    }
  });

  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    try {
      await apiCall('/api/auth/logout', 'POST');
    } catch (e) {}
    localStorage.removeItem('inscope_session');
    state.user = null;
    showToast('Signed out', 'info');
    navigateTo('/');
  });

  document.getElementById('switch-to-signup')?.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/signup');
  });

  document.getElementById('switch-to-login')?.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/login');
  });

  document.querySelectorAll('.auth-trigger-login').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo('/login');
    });
  });

  document.querySelectorAll('.auth-trigger-signup').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo('/signup');
    });
  });

  // BRAND LINK
  document.getElementById('brand-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (state.user) {
      navigateTo('/dashboard');
    } else {
      navigateTo('/');
    }
  });

  // FREELANCER DASHBOARD
  async function loadDashboard() {
    if (state.user) {
      document.getElementById('dash-user-name').innerText = state.user.name.split(' ')[0] || state.user.name;
    }

    try {
      const res = await apiCall('/api/projects');
      const projects = res.projects || [];

      const grid = document.getElementById('projects-grid');
      const emptyState = document.getElementById('dashboard-empty-state');
      const countTag = document.getElementById('projects-count-tag');

      countTag.innerText = `${projects.length} project${projects.length === 1 ? '' : 's'}`;

      if (projects.length === 0) {
        grid.innerHTML = '';
        emptyState.classList.remove('hidden');
        return;
      }

      emptyState.classList.add('hidden');
      grid.innerHTML = projects.map(p => {
        let badgeClass = 'badge-pending';
        let badgeText = 'Waiting for approval';

        if (p.status === 'scope_approved') {
          badgeClass = 'badge-approved';
          badgeText = '✓ Scope approved';
        } else if (p.status === 'draft') {
          badgeClass = 'badge';
          badgeText = 'Draft';
        }

        return `
          <div class="project-card" data-id="${p.id}">
            <div class="pc-top">
              <div>
                <h3 class="pc-name">${escapeHtml(p.name)}</h3>
                <p class="pc-client">${escapeHtml(p.client_name)}</p>
              </div>
              <span class="pc-price">${formatCurrency(p.total_value, p.currency)}</span>
            </div>
            <div class="pc-meta">
              <span>Due ${p.deadline ? formatDate(p.deadline) : 'No date'}</span>
              <span class="badge ${badgeClass}">${badgeText}</span>
            </div>
          </div>
        `;
      }).join('');

      // Add click listeners to project cards
      grid.querySelectorAll('.project-card').forEach(card => {
        card.addEventListener('click', () => {
          const id = card.getAttribute('data-id');
          navigateTo(`/projects/${id}`);
        });
      });

    } catch (err) {
      showToast('Failed to load projects', 'error');
    }
  }

  // DEMO PROJECT LOAD
  async function triggerDemoProject() {
    if (!state.user) {
      navigateTo('/signup');
      showToast('Please sign up to create or view demo projects.', 'info');
      return;
    }

    try {
      const res = await apiCall('/api/projects/demo', 'POST');
      showToast('Demo project loaded! Explore scope and change requests.', 'success');
      navigateTo(`/projects/${res.project_id}`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.getElementById('load-demo-btn')?.addEventListener('click', triggerDemoProject);
  document.getElementById('empty-demo-btn')?.addEventListener('click', triggerDemoProject);

  // STEP-BY-STEP PROJECT CREATION WIZARD
  const createModal = document.getElementById('modal-create-project');
  
  function openCreateModal() {
    if (!state.user) {
      navigateTo('/signup');
      return;
    }
    state.wizardStep = 1;
    renderWizardStep();
    createModal.classList.remove('hidden');
  }

  function closeCreateModal() {
    createModal.classList.add('hidden');
  }

  document.getElementById('open-create-modal-btn')?.addEventListener('click', openCreateModal);
  document.getElementById('empty-create-btn')?.addEventListener('click', openCreateModal);
  document.getElementById('close-project-modal')?.addEventListener('click', closeCreateModal);

  function renderWizardStep() {
    const stepNum = state.wizardStep;
    document.getElementById('wiz-step-num').innerText = stepNum;
    
    const titles = [
      'Project details',
      'Deliverables',
      'Boundaries',
      'Revisions & timeline',
      'Review & Send'
    ];
    document.getElementById('wiz-step-title').innerText = titles[stepNum - 1];

    for (let i = 1; i <= 5; i++) {
      const stepEl = document.getElementById(`wiz-step-${i}`);
      if (stepEl) stepEl.classList.toggle('hidden', i !== stepNum);
    }

    document.getElementById('wiz-back-btn').disabled = (stepNum === 1);
    
    const nextBtn = document.getElementById('wiz-next-btn');
    const submitBtn = document.getElementById('wiz-submit-btn');

    if (stepNum === 5) {
      nextBtn.classList.add('hidden');
      submitBtn.classList.remove('hidden');
      renderWizardReview();
    } else {
      nextBtn.classList.remove('hidden');
      submitBtn.classList.add('hidden');
    }

    if (stepNum === 2) renderDynamicInputs('deliverables-input-list', state.wizardData.deliverables, 'e.g. 5-page website design');
    if (stepNum === 3) {
      renderDynamicInputs('included-input-list', state.wizardData.included, 'e.g. Contact form');
      renderDynamicInputs('excluded-input-list', state.wizardData.excluded, 'e.g. Copywriting');
    }
  }

  function renderDynamicInputs(containerId, itemsArray, placeholder) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = itemsArray.map((item, idx) => `
      <div class="dynamic-input-row">
        <input type="text" class="form-input" value="${escapeHtml(item)}" data-idx="${idx}" placeholder="${placeholder}">
        <button type="button" class="remove-input-btn" data-idx="${idx}">&times;</button>
      </div>
    `).join('');

    container.querySelectorAll('input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const idx = parseInt(e.target.getAttribute('data-idx'));
        itemsArray[idx] = e.target.value;
      });
    });

    container.querySelectorAll('.remove-input-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.target.getAttribute('data-idx'));
        itemsArray.splice(idx, 1);
        renderDynamicInputs(containerId, itemsArray, placeholder);
      });
    });
  }

  document.getElementById('add-deliverable-btn')?.addEventListener('click', () => {
    state.wizardData.deliverables.push('');
    renderDynamicInputs('deliverables-input-list', state.wizardData.deliverables, 'e.g. 5-page website design');
  });

  document.getElementById('add-included-btn')?.addEventListener('click', () => {
    state.wizardData.included.push('');
    renderDynamicInputs('included-input-list', state.wizardData.included, 'e.g. Contact form');
  });

  document.getElementById('add-excluded-btn')?.addEventListener('click', () => {
    state.wizardData.excluded.push('');
    renderDynamicInputs('excluded-input-list', state.wizardData.excluded, 'e.g. Copywriting');
  });

  document.getElementById('wiz-next-btn')?.addEventListener('click', () => {
    if (state.wizardStep === 1) {
      const name = document.getElementById('wiz-name').value;
      const client = document.getElementById('wiz-client-name').value;
      const price = document.getElementById('wiz-price').value;
      if (!name || !client || !price) {
        showToast('Please fill in Project Name, Client Name, and Price.', 'error');
        return;
      }
    }

    if (state.wizardStep < 5) {
      state.wizardStep++;
      renderWizardStep();
    }
  });

  document.getElementById('wiz-back-btn')?.addEventListener('click', () => {
    if (state.wizardStep > 1) {
      state.wizardStep--;
      renderWizardStep();
    }
  });

  function renderWizardReview() {
    const name = document.getElementById('wiz-name').value;
    const client = document.getElementById('wiz-client-name').value;
    const price = document.getElementById('wiz-price').value;
    const currency = document.getElementById('wiz-currency').value;

    document.getElementById('rev-project-name').innerText = name;
    document.getElementById('rev-client-name').innerText = client;
    document.getElementById('rev-price').innerText = formatCurrency(price, currency);

    document.getElementById('rev-deliverables-list').innerHTML = state.wizardData.deliverables.filter(x => x.trim()).map(x => `<li>✓ ${escapeHtml(x)}</li>`).join('') || '<li>None specified</li>';
    document.getElementById('rev-included-list').innerHTML = state.wizardData.included.filter(x => x.trim()).map(x => `<li>✓ ${escapeHtml(x)}</li>`).join('') || '<li>None specified</li>';
    document.getElementById('rev-excluded-list').innerHTML = state.wizardData.excluded.filter(x => x.trim()).map(x => `<li>× ${escapeHtml(x)}</li>`).join('') || '<li>None specified</li>';
  }

  document.getElementById('wiz-submit-btn')?.addEventListener('click', async () => {
    const payload = {
      name: document.getElementById('wiz-name').value,
      client_name: document.getElementById('wiz-client-name').value,
      client_email: document.getElementById('wiz-client-email').value,
      price: document.getElementById('wiz-price').value,
      currency: document.getElementById('wiz-currency').value,
      deadline: document.getElementById('wiz-deadline').value,
      revision_rounds: document.getElementById('wiz-revisions').value,
      deliverables: state.wizardData.deliverables.filter(x => x.trim()),
      included: state.wizardData.included.filter(x => x.trim()),
      excluded: state.wizardData.excluded.filter(x => x.trim())
    };

    const btn = document.getElementById('wiz-submit-btn');
    try {
      btn.disabled = true;
      btn.innerText = 'Creating project...';
      const res = await apiCall('/api/projects', 'POST', payload);
      closeCreateModal();
      showToast('Project scope created and ready for client approval!', 'success');
      navigateTo(`/projects/${res.project_id}`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerText = 'Send scope to client';
    }
  });

  // FREELANCER PROJECT DETAIL PAGE
  async function loadProjectDetails(id) {
    try {
      const res = await apiCall(`/api/projects/${id}`);
      const p = res.project;
      state.currentProject = p;

      document.getElementById('pd-name').innerText = p.name;
      document.getElementById('pd-client').innerText = p.client_name;
      document.getElementById('pd-currency').innerText = p.currency;
      
      const badge = document.getElementById('pd-status-badge');
      if (p.status === 'scope_approved') {
        badge.className = 'badge badge-approved';
        badge.innerText = '✓ Scope Approved';
      } else {
        badge.className = 'badge badge-pending';
        badge.innerText = 'Waiting for approval';
      }

      // Share URL
      const shareUrl = `${window.location.origin}/scope/${p.share_token}`;
      document.getElementById('pd-share-url-input').value = shareUrl;
      document.getElementById('pd-open-client-view').href = `/scope/${p.share_token}`;

      // Overview Tab Stats
      document.getElementById('pd-stat-base-price').innerText = formatCurrency(p.price, p.currency);
      document.getElementById('pd-stat-changes-price').innerText = `+${formatCurrency(p.approved_changes_total, p.currency)}`;
      document.getElementById('pd-stat-total-price').innerText = formatCurrency(p.total_value, p.currency);
      document.getElementById('pd-stat-deadline').innerText = p.deadline ? formatDate(p.deadline) : 'Not specified';

      const appTag = document.getElementById('pd-approval-status-tag');
      const appDesc = document.getElementById('pd-approval-desc');
      if (p.status === 'scope_approved') {
        appTag.className = 'badge badge-approved';
        appTag.innerText = '✓ Approved';
        appDesc.innerText = `Scope officially approved by ${p.approved_by_name || p.client_name} on ${formatDate(p.approved_at)}. This baseline is locked.`;
      } else {
        appTag.className = 'badge badge-pending';
        appTag.innerText = 'Waiting for client approval';
        appDesc.innerText = 'Send the scope URL to your client. Once approved, the scope baseline will be locked.';
      }

      // Scope Tab
      document.getElementById('pd-scope-doc-title').innerText = p.name;
      document.getElementById('pd-scope-doc-price').innerText = formatCurrency(p.price, p.currency);
      document.getElementById('pd-scope-revisions').innerText = p.revision_rounds;

      document.getElementById('pd-scope-deliverables').innerHTML = (p.deliverables || []).map(x => `<li>✓ ${escapeHtml(x)}</li>`).join('');
      document.getElementById('pd-scope-included').innerHTML = (p.included || []).map(x => `<li>${escapeHtml(x)}</li>`).join('');
      document.getElementById('pd-scope-excluded').innerHTML = (p.excluded || []).map(x => `<li>${escapeHtml(x)}</li>`).join('');

      // Changes Tab
      const crList = p.change_requests || [];
      document.getElementById('pd-changes-count').innerText = crList.length;
      
      const crContainer = document.getElementById('pd-changes-list');
      const crEmpty = document.getElementById('pd-changes-empty');

      if (crList.length === 0) {
        crContainer.innerHTML = '';
        crEmpty.classList.remove('hidden');
      } else {
        crEmpty.classList.add('hidden');
        crContainer.innerHTML = crList.map(cr => {
          let stBadge = 'badge-pending';
          let stText = 'Waiting for client';
          if (cr.status === 'approved') {
            stBadge = 'badge-approved';
            stText = '✓ Change approved';
          } else if (cr.status === 'declined') {
            stBadge = 'badge-declined';
            stText = 'Declined';
          }

          const crUrl = `${window.location.origin}/change-request/${cr.share_token}`;
          return `
            <div class="change-card">
              <div>
                <span class="change-num">CHANGE REQUEST #${String(cr.request_number).padStart(3, '0')}</span>
                <div class="change-desc">${escapeHtml(cr.description)}</div>
                <div class="change-meta">+${formatCurrency(cr.price, p.currency)} &bull; +${cr.extra_days} days</div>
              </div>
              <div class="text-right">
                <span class="badge ${stBadge}">${stText}</span>
                <div class="mt-2">
                  <button class="btn btn-secondary btn-sm copy-cr-link-btn" data-url="${crUrl}">Copy client link</button>
                  <a href="/change-request/${cr.share_token}" target="_blank" class="btn btn-outline btn-sm">Preview ↗</a>
                </div>
              </div>
            </div>
          `;
        }).join('');

        crContainer.querySelectorAll('.copy-cr-link-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            const url = e.target.getAttribute('data-url');
            navigator.clipboard.writeText(url);
            showToast('Change request client link copied!', 'success');
          });
        });
      }

      // Activity Tab
      const actContainer = document.getElementById('pd-activity-list');
      actContainer.innerHTML = (p.activities || []).map(act => `
        <div class="activity-item">
          <span class="activity-time">${formatDate(act.timestamp)}</span>
          <div class="activity-text">${escapeHtml(act.description)}</div>
        </div>
      `).join('');

    } catch (err) {
      showToast('Failed to load project details', 'error');
    }
  }

  function safeCopy(text, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showToast(msg, 'success');
      }).catch(() => {
        execCopyFallback(text, msg);
      });
    } else {
      execCopyFallback(text, msg);
    }
  }

  function execCopyFallback(text, msg) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(msg, 'success');
    } catch {
      showToast('Copy text: ' + text, 'info');
    }
  }

  // COPY SHARE LINK HANDLERS
  document.getElementById('pd-copy-share-btn')?.addEventListener('click', () => {
    const input = document.getElementById('pd-share-url-input');
    if (input) safeCopy(input.value, 'Client scope link copied to clipboard!');
  });

  document.getElementById('pd-share-url-copy-btn')?.addEventListener('click', () => {
    const input = document.getElementById('pd-share-url-input');
    if (input) safeCopy(input.value, 'Client scope link copied to clipboard!');
  });

  // TABS SWITCHER
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      const tab = btn.getAttribute('data-tab');
      document.getElementById(`tab-${tab}`)?.classList.add('active');
    });
  });

  // CREATE CHANGE REQUEST MODAL
  const crModal = document.getElementById('modal-create-cr');
  function openCRModal() {
    crModal.classList.remove('hidden');
  }
  function closeCRModal() {
    crModal.classList.add('hidden');
  }
  document.getElementById('pd-new-cr-btn')?.addEventListener('click', openCRModal);
  document.getElementById('pd-changes-new-btn')?.addEventListener('click', openCRModal);
  document.getElementById('empty-cr-btn')?.addEventListener('click', openCRModal);
  document.getElementById('close-cr-modal')?.addEventListener('click', closeCRModal);
  document.getElementById('cancel-cr-btn')?.addEventListener('click', closeCRModal);

  document.getElementById('create-cr-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const description = document.getElementById('cr-description').value;
    const price = document.getElementById('cr-price').value;
    const extra_days = document.getElementById('cr-days').value;
    const submitBtn = document.getElementById('submit-cr-btn');

    try {
      submitBtn.disabled = true;
      submitBtn.innerText = 'Creating request...';
      await apiCall(`/api/projects/${state.currentProjectId}/change-requests`, 'POST', {
        description,
        price,
        extra_days
      });
      closeCRModal();
      showToast('Change request created!', 'success');
      loadProjectDetails(state.currentProjectId);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerText = 'Create request';
    }
  });

  // PUBLIC CLIENT SCOPE VIEW & APPROVAL
  async function loadClientScope(token) {
    try {
      const res = await apiCall(`/api/public/scope/${token}`);
      const s = res.scope;

      document.getElementById('cs-project-name').innerText = s.name;
      document.getElementById('cs-freelancer-name').innerText = s.freelancer_name;
      document.getElementById('cs-client-name').innerText = s.client_name;
      document.getElementById('cs-project-price').innerText = formatCurrency(s.price, s.currency);
      document.getElementById('cs-project-deadline').innerText = s.deadline ? formatDate(s.deadline) : 'Not specified';
      document.getElementById('cs-project-revisions').innerText = `${s.revision_rounds} rounds`;

      document.getElementById('cs-deliverables-list').innerHTML = (s.deliverables || []).map(x => `<li>✓ ${escapeHtml(x)}</li>`).join('');
      document.getElementById('cs-included-list').innerHTML = (s.included || []).map(x => `<li>${escapeHtml(x)}</li>`).join('');
      document.getElementById('cs-excluded-list').innerHTML = (s.excluded || []).map(x => `<li>${escapeHtml(x)}</li>`).join('');

      const appBanner = document.getElementById('cs-approved-banner');
      const actionBrd = document.getElementById('cs-action-bar');

      if (s.status === 'scope_approved') {
        appBanner.classList.remove('hidden');
        actionBrd.classList.add('hidden');
        document.getElementById('cs-approved-meta').innerText = `Approved on ${formatDate(s.approved_at)} by ${s.approved_by_name || s.client_name}`;
      } else {
        appBanner.classList.add('hidden');
        actionBrd.classList.remove('hidden');
      }

    } catch (err) {
      showToast('Unable to load client scope document.', 'error');
    }
  }

  // CLIENT APPROVAL MODAL HANDLERS
  const approveModal = document.getElementById('modal-client-approve');
  document.getElementById('cs-open-approve-modal')?.addEventListener('click', () => {
    approveModal.classList.remove('hidden');
  });
  document.getElementById('cancel-client-approve')?.addEventListener('click', () => {
    approveModal.classList.add('hidden');
  });

  document.getElementById('confirm-client-approve-btn')?.addEventListener('click', async () => {
    const client_name = document.getElementById('approve-client-name').value || 'Client';
    const client_email = document.getElementById('approve-client-email').value || '';
    const btn = document.getElementById('confirm-client-approve-btn');

    try {
      btn.disabled = true;
      btn.innerText = 'Approving...';
      const res = await apiCall(`/api/public/scope/${state.currentScopeToken}/approve`, 'POST', {
        client_name,
        client_email
      });
      approveModal.classList.add('hidden');
      showToast('Project scope officially approved!', 'success');
      loadClientScope(state.currentScopeToken);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerText = 'Approve scope';
    }
  });

  // PUBLIC CLIENT CHANGE REQUEST VIEW & RESPOND
  async function loadClientChangeRequest(token) {
    try {
      const res = await apiCall(`/api/public/change-request/${token}`);
      const cr = res.change_request;

      document.getElementById('ccr-num').innerText = `CHANGE REQUEST #${String(cr.request_number).padStart(3, '0')}`;
      document.getElementById('ccr-description').innerText = cr.description;
      document.getElementById('ccr-base-price').innerText = formatCurrency(cr.baseline_price, cr.currency);
      document.getElementById('ccr-add-price').innerText = `+${formatCurrency(cr.price, cr.currency)}`;
      document.getElementById('ccr-add-days').innerText = `+${cr.extra_days} days`;
      document.getElementById('ccr-total-price').innerText = formatCurrency(cr.new_total_price, cr.currency);

      const statusBanner = document.getElementById('ccr-status-banner');
      const actionBar = document.getElementById('ccr-action-bar');

      if (cr.status === 'approved') {
        statusBanner.className = 'approved-banner';
        statusBanner.innerHTML = `
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <div>
            <strong>Change Request Approved</strong>
            <div class="banner-sub">Project total updated to ${formatCurrency(cr.new_total_price, cr.currency)} on ${formatDate(cr.approved_at)}</div>
          </div>
        `;
        statusBanner.classList.remove('hidden');
        actionBar.classList.add('hidden');
      } else if (cr.status === 'declined') {
        statusBanner.className = 'approved-banner';
        statusBanner.style.backgroundColor = '#FEF2F2';
        statusBanner.style.borderColor = '#FCA5A5';
        statusBanner.style.color = '#EF4444';
        statusBanner.innerHTML = `
          <div>
            <strong>Change Request Declined</strong>
            <div class="banner-sub">This change request was declined by the client.</div>
          </div>
        `;
        statusBanner.classList.remove('hidden');
        actionBar.classList.add('hidden');
      } else {
        statusBanner.classList.add('hidden');
        actionBar.classList.remove('hidden');
      }

    } catch (err) {
      showToast('Unable to load change request', 'error');
    }
  }

  document.getElementById('ccr-approve-btn')?.addEventListener('click', async () => {
    try {
      await apiCall(`/api/public/change-request/${state.currentCRToken}/respond`, 'POST', { action: 'approve' });
      showToast('Change request approved! Project total updated.', 'success');
      loadClientChangeRequest(state.currentCRToken);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('ccr-decline-btn')?.addEventListener('click', async () => {
    try {
      await apiCall(`/api/public/change-request/${state.currentCRToken}/respond`, 'POST', { action: 'decline' });
      showToast('Change request declined.', 'info');
      loadClientChangeRequest(state.currentCRToken);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // HOMEPAGE INTERACTIVE MINIATURE DEMO WIDGET
  document.getElementById('preview-demo-cr-btn')?.addEventListener('click', () => {
    showToast('Verqio preview: Change request created for +$150!', 'success');
    const badge = document.querySelector('.outside-scope-badge');
    if (badge) {
      badge.style.backgroundColor = '#ECFDF5';
      badge.style.color = '#10B981';
      badge.style.borderColor = '#A7F3D0';
      badge.innerText = '✓ CHANGE CREATED (+ $150)';
    }
  });

  // HELPERS
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  }

  // GLOBAL LINK & POPSTATE LISTENER
  window.addEventListener('popstate', () => {
    renderRoute(window.location.pathname);
  });

  document.addEventListener('click', (e) => {
    const anchor = e.target.closest('a');
    if (anchor && anchor.getAttribute('href')?.startsWith('/')) {
      const href = anchor.getAttribute('href');
      if (href !== '#' && !anchor.target) {
        e.preventDefault();
        navigateTo(href);
      }
    }
  });

  // INIT APP
  initAuth();

})();
