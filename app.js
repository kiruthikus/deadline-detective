(() => {
  const OVERRIDE_STORAGE_KEY = 'deadlineDetectives.supabaseOverride.v1';

  /** @typedef {{ id: string, user_id: string, subject: string, details: string, deadline: string, completed: boolean, completed_at?: string | null }} Assignment */

  let supabaseClient = null;
  let currentUser = null;
  let authMode = 'login'; // 'login' | 'signup'

  /** @type {Assignment[]} */
  let assignments = [];
  let activeSubjectFilter = 'ALL';
  let searchQuery = '';

  // Auth DOM
  const authView = document.getElementById('auth-view');
  const appView = document.getElementById('app-view');
  const setupBanner = document.getElementById('supabase-setup-banner');
  const setupUrlInput = document.getElementById('setup-url');
  const setupKeyInput = document.getElementById('setup-key');
  const saveSetupBtn = document.getElementById('save-setup-btn');

  const tabLogin = document.getElementById('tab-login');
  const tabSignup = document.getElementById('tab-signup');
  const authForm = document.getElementById('auth-form');
  const nameField = document.getElementById('name-field');
  const authNameInput = document.getElementById('auth-name');
  const authEmailInput = document.getElementById('auth-email');
  const authPasswordInput = document.getElementById('auth-password');
  const authErrorEl = document.getElementById('auth-error');
  const authSuccessEl = document.getElementById('auth-success');
  const authSubmitBtn = document.getElementById('auth-submit-btn');
  const userDisplayEl = document.getElementById('user-display');
  const logoutBtn = document.getElementById('logout-btn');

  // App DOM
  const form = document.getElementById('assignment-form');
  const formHeading = document.getElementById('form-heading');
  const editingIdInput = document.getElementById('editing-id');
  const subjectInput = document.getElementById('subject-input');
  const detailsInput = document.getElementById('details-input');
  const dateInput = document.getElementById('deadline-date');
  const timeInput = document.getElementById('deadline-time');
  const formError = document.getElementById('form-error');
  const submitBtn = document.getElementById('submit-btn');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');
  const quickSubjectsEl = document.getElementById('quick-subjects');
  const subjectSuggestionsEl = document.getElementById('subject-suggestions');

  const subjectFiltersEl = document.getElementById('subject-filters');
  const searchInput = document.getElementById('search-input');

  const pendingListEl = document.getElementById('pending-list');
  const completedListEl = document.getElementById('completed-list');
  const pendingEmptyEl = document.getElementById('pending-empty');
  const completedEmptyEl = document.getElementById('completed-empty');
  const pendingCountEl = document.getElementById('pending-count');
  const completedCountEl = document.getElementById('completed-count');
  const clearCompletedBtn = document.getElementById('clear-completed-btn');

  const statUrgentEl = document.getElementById('stat-urgent');
  const statUrgentPill = document.getElementById('stat-urgent-pill');
  const statPendingEl = document.getElementById('stat-pending');
  const statCompletedEl = document.getElementById('stat-completed');

  // ---------- Supabase Init ----------
  function getSupabaseConfig() {
    const fileCfg = window.DEADLINE_DETECTIVES_CONFIG || {};
    let override = null;
    try {
      const raw = localStorage.getItem(OVERRIDE_STORAGE_KEY);
      if (raw) override = JSON.parse(raw);
    } catch {
      override = null;
    }

    const url = (override && override.url) || fileCfg.SUPABASE_URL || '';
    const key = (override && override.key) || fileCfg.SUPABASE_ANON_KEY || '';
    const isPlaceholder =
      !url ||
      !key ||
      url.includes('YOUR_PROJECT_ID') ||
      key.includes('YOUR_SUPABASE_ANON_KEY');

    return { url, key, isConfigured: !isPlaceholder };
  }

  function initSupabaseClient() {
    const cfg = getSupabaseConfig();
    setupBanner.hidden = cfg.isConfigured;

    if (!cfg.isConfigured || !window.supabase) {
      supabaseClient = null;
      return false;
    }

    supabaseClient = window.supabase.createClient(cfg.url, cfg.key);
    return true;
  }

  // ---------- Auth Helpers ----------
  function showAuthError(msg) {
    authErrorEl.textContent = msg;
    authErrorEl.hidden = false;
    authSuccessEl.hidden = true;
  }

  function showAuthSuccess(msg) {
    authSuccessEl.textContent = msg;
    authSuccessEl.hidden = false;
    authErrorEl.hidden = true;
  }

  function clearAuthMessages() {
    authErrorEl.hidden = true;
    authErrorEl.textContent = '';
    authSuccessEl.hidden = true;
    authSuccessEl.textContent = '';
  }

  function setAuthMode(mode) {
    authMode = mode;
    const isSignup = mode === 'signup';
    tabLogin.classList.toggle('active', !isSignup);
    tabLogin.setAttribute('aria-selected', String(!isSignup));
    tabSignup.classList.toggle('active', isSignup);
    tabSignup.setAttribute('aria-selected', String(isSignup));
    nameField.hidden = !isSignup;
    authPasswordInput.autocomplete = isSignup ? 'new-password' : 'current-password';
    authSubmitBtn.textContent = isSignup ? 'Create Student Account' : 'Log In to Notebook';
    clearAuthMessages();
  }

  function showLoggedInState(user) {
    currentUser = user;
    const fullName = user.user_metadata && user.user_metadata.full_name;
    userDisplayEl.textContent = fullName || user.email || 'Student';
    authView.hidden = true;
    appView.hidden = false;
    setDefaultDate();
    fetchAssignments();
  }

  function showLoggedOutState() {
    currentUser = null;
    assignments = [];
    appView.hidden = true;
    authView.hidden = false;
    resetForm();
  }

  // ---------- Database CRUD ----------
  async function fetchAssignments() {
    if (!supabaseClient || !currentUser) return;
    const { data, error } = await supabaseClient
      .from('assignments')
      .select('*')
      .order('deadline', { ascending: true });

    if (error) {
      showError(`Could not load assignments: ${error.message}`);
      return;
    }

    assignments = data || [];
    render();
  }

  async function toggleAssignmentComplete(item) {
    if (!supabaseClient || !currentUser) return;
    const nextCompleted = !item.completed;
    const nextCompletedAt = nextCompleted ? new Date().toISOString() : null;

    const { error } = await supabaseClient
      .from('assignments')
      .update({ completed: nextCompleted, completed_at: nextCompletedAt })
      .eq('id', item.id);

    if (error) {
      showError(`Could not update assignment: ${error.message}`);
      return;
    }

    item.completed = nextCompleted;
    item.completed_at = nextCompletedAt;
    render();
  }

  async function deleteAssignment(item) {
    if (!supabaseClient || !currentUser) return;
    const { error } = await supabaseClient
      .from('assignments')
      .delete()
      .eq('id', item.id);

    if (error) {
      showError(`Could not delete assignment: ${error.message}`);
      return;
    }

    assignments = assignments.filter((a) => a.id !== item.id);
    if (editingIdInput.value === item.id) {
      resetForm();
    }
    render();
  }

  // ---------- UI Helpers ----------
  function toLocalDateInputValue(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function setDefaultDate() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dateInput.value = toLocalDateInputValue(tomorrow);
    timeInput.value = '23:59';
  }

  function showError(message) {
    formError.textContent = message;
    formError.hidden = false;
  }

  function clearError() {
    formError.textContent = '';
    formError.hidden = true;
  }

  function resetForm() {
    editingIdInput.value = '';
    formHeading.textContent = 'Add Assignment';
    submitBtn.textContent = 'Add to Notebook';
    cancelEditBtn.hidden = true;
    form.reset();
    setDefaultDate();
    clearError();
  }

  function startEdit(assignment) {
    const d = new Date(assignment.deadline);
    const pad = (n) => String(n).padStart(2, '0');
    editingIdInput.value = assignment.id;
    subjectInput.value = assignment.subject;
    detailsInput.value = assignment.details;
    dateInput.value = toLocalDateInputValue(d);
    timeInput.value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

    formHeading.textContent = 'Edit Assignment';
    submitBtn.textContent = 'Save Changes';
    cancelEditBtn.hidden = false;
    clearError();
    subjectInput.focus();
  }

  function getUrgencyInfo(deadlineIso) {
    const now = new Date();
    const due = new Date(deadlineIso);
    const diffMs = due.getTime() - now.getTime();

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfDueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    const dayDiff = Math.round((startOfDueDay - startOfToday) / (1000 * 60 * 60 * 24));

    if (diffMs < 0) {
      const overdueHours = Math.abs(Math.floor(diffMs / (1000 * 60 * 60)));
      const label =
        overdueHours < 24
          ? overdueHours <= 1
            ? 'Overdue'
            : `Overdue by ${overdueHours}h`
          : `Overdue by ${Math.abs(dayDiff) || 1}d`;
      return { level: 'overdue', label, isUrgent: true };
    }

    if (dayDiff === 0) return { level: 'today', label: 'Due Today', isUrgent: true };
    if (dayDiff === 1) return { level: 'soon', label: 'Due Tomorrow', isUrgent: true };
    if (dayDiff <= 3) return { level: 'soon', label: `In ${dayDiff} days`, isUrgent: false };
    return { level: 'upcoming', label: `In ${dayDiff} days`, isUrgent: false };
  }

  function formatDeadline(deadlineIso) {
    const d = new Date(deadlineIso);
    return d.toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  function renderSubjectFiltersAndSuggestions() {
    const subjects = Array.from(
      new Set(assignments.map((a) => a.subject.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    subjectSuggestionsEl.innerHTML = '';
    subjects.forEach((subj) => {
      const opt = document.createElement('option');
      opt.value = subj;
      subjectSuggestionsEl.appendChild(opt);
    });

    if (activeSubjectFilter !== 'ALL' && !subjects.includes(activeSubjectFilter)) {
      activeSubjectFilter = 'ALL';
    }

    subjectFiltersEl.innerHTML = '';
    const allChip = document.createElement('button');
    allChip.type = 'button';
    allChip.className = `chip ${activeSubjectFilter === 'ALL' ? 'active' : ''}`;
    allChip.textContent = 'All Subjects';
    allChip.addEventListener('click', () => {
      activeSubjectFilter = 'ALL';
      render();
    });
    subjectFiltersEl.appendChild(allChip);

    subjects.forEach((subj) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chip ${activeSubjectFilter === subj ? 'active' : ''}`;
      chip.textContent = subj;
      chip.addEventListener('click', () => {
        activeSubjectFilter = subj;
        render();
      });
      subjectFiltersEl.appendChild(chip);
    });
  }

  function createAssignmentCard(item) {
    const li = document.createElement('li');
    const urgency = getUrgencyInfo(item.deadline);
    li.className = `assignment-card ${
      item.completed ? 'is-completed' : `urgency-${urgency.level}`
    }`;

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'check-btn';
    checkBtn.setAttribute(
      'aria-label',
      item.completed ? `Mark "${item.details}" as pending` : `Mark "${item.details}" as completed`
    );
    checkBtn.innerHTML = item.completed ? '&#10003;' : '';
    checkBtn.addEventListener('click', () => toggleAssignmentComplete(item));

    const body = document.createElement('div');
    body.className = 'card-body';

    const metaTop = document.createElement('div');
    metaTop.className = 'card-meta-top';

    const subjTag = document.createElement('span');
    subjTag.className = 'subject-tag';
    subjTag.textContent = item.subject;
    metaTop.appendChild(subjTag);

    const statusPill = document.createElement('span');
    statusPill.className = `urgency-pill ${item.completed ? 'done' : urgency.level}`;
    statusPill.textContent = item.completed ? 'Completed' : urgency.label;
    metaTop.appendChild(statusPill);

    const detailsP = document.createElement('p');
    detailsP.className = 'card-details';
    detailsP.textContent = item.details;

    const deadlineP = document.createElement('p');
    deadlineP.className = 'card-deadline';
    deadlineP.textContent = `Due: ${formatDeadline(item.deadline)}`;

    body.append(metaTop, detailsP, deadlineP);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'icon-btn';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => startEdit(item));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'icon-btn delete';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => deleteAssignment(item));

    actions.append(editBtn, deleteBtn);
    li.append(checkBtn, body, actions);
    return li;
  }

  function render() {
    renderSubjectFiltersAndSuggestions();

    const query = searchQuery.trim().toLowerCase();
    const matchesFilter = (item) => {
      if (activeSubjectFilter !== 'ALL' && item.subject !== activeSubjectFilter) {
        return false;
      }
      if (
        query &&
        !item.subject.toLowerCase().includes(query) &&
        !item.details.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    };

    const allPending = assignments.filter((a) => !a.completed);
    const allCompleted = assignments.filter((a) => a.completed);

    const visiblePending = allPending
      .filter(matchesFilter)
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());

    const visibleCompleted = allCompleted
      .filter(matchesFilter)
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());

    const urgentCount = allPending.filter((a) => getUrgencyInfo(a.deadline).isUrgent).length;
    statUrgentEl.textContent = String(urgentCount);
    statUrgentPill.classList.toggle('has-urgent', urgentCount > 0);
    statPendingEl.textContent = String(allPending.length);
    statCompletedEl.textContent = String(allCompleted.length);

    pendingCountEl.textContent = String(visiblePending.length);
    completedCountEl.textContent = String(visibleCompleted.length);
    clearCompletedBtn.hidden = allCompleted.length === 0;

    pendingListEl.innerHTML = '';
    visiblePending.forEach((item) => pendingListEl.appendChild(createAssignmentCard(item)));
    pendingEmptyEl.hidden = visiblePending.length > 0;

    completedListEl.innerHTML = '';
    visibleCompleted.forEach((item) => completedListEl.appendChild(createAssignmentCard(item)));
    completedEmptyEl.hidden = visibleCompleted.length > 0;
  }

  // ---------- Event Listeners ----------
  tabLogin.addEventListener('click', () => setAuthMode('login'));
  tabSignup.addEventListener('click', () => setAuthMode('signup'));

  saveSetupBtn.addEventListener('click', () => {
    const url = setupUrlInput.value.trim();
    const key = setupKeyInput.value.trim();
    if (!url || !key) {
      showAuthError('Please paste both your Supabase Project URL and Anon Key.');
      return;
    }
    localStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify({ url, key }));
    if (initSupabaseClient()) {
      clearAuthMessages();
      showAuthSuccess('Supabase connected! You can now sign up or log in.');
      attachAuthListener();
    }
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthMessages();

    if (!supabaseClient) {
      showAuthError('Please connect your Supabase Project URL and Anon Key above first.');
      return;
    }

    const email = authEmailInput.value.trim();
    const password = authPasswordInput.value;
    const fullName = authNameInput.value.trim();

    if (!email) {
      showAuthError('Please enter your email address.');
      authEmailInput.focus();
      return;
    }
    if (password.length < 6) {
      showAuthError('Password must be at least 6 characters.');
      authPasswordInput.focus();
      return;
    }

    authSubmitBtn.disabled = true;
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: fullName ? { data: { full_name: fullName } } : undefined,
        });
        if (error) {
          showAuthError(error.message);
          return;
        }
        if (data.session && data.user) {
          showLoggedInState(data.user);
        } else {
          showAuthSuccess('Account created! Check your email to confirm, then log in.');
          setAuthMode('login');
        }
      } else {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          showAuthError(error.message);
          return;
        }
        if (data.user) {
          showLoggedInState(data.user);
        }
      }
    } finally {
      authSubmitBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', async () => {
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    showLoggedOutState();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    if (!supabaseClient || !currentUser) return;

    const subject = subjectInput.value.trim();
    const details = detailsInput.value.trim();
    const dateVal = dateInput.value;
    const timeVal = timeInput.value || '23:59';

    if (!subject) {
      showError('Please enter a subject name.');
      subjectInput.focus();
      return;
    }
    if (!details) {
      showError('Please enter the assignment details.');
      detailsInput.focus();
      return;
    }
    if (!dateVal) {
      showError('Please pick a submission date.');
      dateInput.focus();
      return;
    }

    const deadlineDate = new Date(`${dateVal}T${timeVal}`);
    if (Number.isNaN(deadlineDate.getTime())) {
      showError('Please enter a valid date and time.');
      return;
    }

    submitBtn.disabled = true;
    try {
      const editingId = editingIdInput.value;
      if (editingId) {
        const { data, error } = await supabaseClient
          .from('assignments')
          .update({
            subject,
            details,
            deadline: deadlineDate.toISOString(),
          })
          .eq('id', editingId)
          .select()
          .single();

        if (error) {
          showError(`Could not save changes: ${error.message}`);
          return;
        }

        const idx = assignments.findIndex((a) => a.id === editingId);
        if (idx !== -1 && data) assignments[idx] = data;
      } else {
        const { data, error } = await supabaseClient
          .from('assignments')
          .insert({
            user_id: currentUser.id,
            subject,
            details,
            deadline: deadlineDate.toISOString(),
            completed: false,
          })
          .select()
          .single();

        if (error) {
          showError(`Could not add assignment: ${error.message}`);
          return;
        }

        if (data) assignments.push(data);
      }

      resetForm();
      render();
    } finally {
      submitBtn.disabled = false;
    }
  });

  cancelEditBtn.addEventListener('click', resetForm);

  quickSubjectsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-subject]');
    if (!btn) return;
    subjectInput.value = btn.dataset.subject || '';
    detailsInput.focus();
  });

  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    render();
  });

  clearCompletedBtn.addEventListener('click', async () => {
    if (!supabaseClient || !currentUser) return;
    const { error } = await supabaseClient
      .from('assignments')
      .delete()
      .eq('user_id', currentUser.id)
      .eq('completed', true);

    if (error) {
      showError(`Could not clear completed assignments: ${error.message}`);
      return;
    }

    assignments = assignments.filter((a) => !a.completed);
    render();
  });

  let authListenerAttached = false;
  function attachAuthListener() {
    if (!supabaseClient || authListenerAttached) return;
    authListenerAttached = true;
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      if (session && session.user) {
        if (!currentUser || currentUser.id !== session.user.id) {
          showLoggedInState(session.user);
        }
      } else if (currentUser) {
        showLoggedOutState();
      }
    });
  }

  // ---------- Bootstrap ----------
  async function bootstrap() {
    setAuthMode('login');
    const ready = initSupabaseClient();
    if (!ready) {
      showLoggedOutState();
      return;
    }

    attachAuthListener();
    const { data } = await supabaseClient.auth.getSession();
    if (data && data.session && data.session.user) {
      showLoggedInState(data.session.user);
    } else {
      showLoggedOutState();
    }
  }

  bootstrap();
})();
