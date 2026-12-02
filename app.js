(() => {
  const STORAGE_KEY = 'deadlineDetectives.assignments.v1';

  /** @typedef {{ id: string, subject: string, details: string, deadline: string, completed: boolean, completedAt?: string }} Assignment */

  /** @type {Assignment[]} */
  let assignments = [];
  let activeSubjectFilter = 'ALL';
  let searchQuery = '';

  // DOM references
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

  function toLocalDateInputValue(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function createSeedAssignments() {
    const now = new Date();
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59);
    const inTwoDays = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 17, 0);
    const inFiveDays = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5, 23, 59);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 18, 0);

    return [
      {
        id: crypto.randomUUID ? crypto.randomUUID() : `seed-1-${Date.now()}`,
        subject: 'Calculus I',
        details: 'Problem Set 4 (Questions 1–8) — upload PDF on course portal',
        deadline: todayEnd.toISOString(),
        completed: false,
      },
      {
        id: crypto.randomUUID ? crypto.randomUUID() : `seed-2-${Date.now()}`,
        subject: 'Intro to CS',
        details: 'Lab 3: Loops & Functions starter code submission',
        deadline: inTwoDays.toISOString(),
        completed: false,
      },
      {
        id: crypto.randomUUID ? crypto.randomUUID() : `seed-3-${Date.now()}`,
        subject: 'English 101',
        details: 'Peer review comments for two classmates’ essay drafts',
        deadline: inFiveDays.toISOString(),
        completed: false,
      },
      {
        id: crypto.randomUUID ? crypto.randomUUID() : `seed-4-${Date.now()}`,
        subject: 'Physics',
        details: 'Pre-lab quiz on Kinematics',
        deadline: yesterday.toISOString(),
        completed: true,
        completedAt: yesterday.toISOString(),
      },
    ];
  }

  function loadAssignments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        assignments = createSeedAssignments();
        saveAssignments();
        return;
      }
      const parsed = JSON.parse(raw);
      assignments = Array.isArray(parsed) ? parsed : [];
    } catch {
      assignments = [];
    }
  }

  function saveAssignments() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(assignments));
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

    if (dayDiff === 0) {
      return { level: 'today', label: 'Due Today', isUrgent: true };
    }

    if (dayDiff === 1) {
      return { level: 'soon', label: 'Due Tomorrow', isUrgent: true };
    }

    if (dayDiff <= 3) {
      return { level: 'soon', label: `In ${dayDiff} days`, isUrgent: false };
    }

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
    checkBtn.addEventListener('click', () => {
      item.completed = !item.completed;
      item.completedAt = item.completed ? new Date().toISOString() : undefined;
      saveAssignments();
      render();
    });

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
    deleteBtn.addEventListener('click', () => {
      assignments = assignments.filter((a) => a.id !== item.id);
      if (editingIdInput.value === item.id) {
        resetForm();
      }
      saveAssignments();
      render();
    });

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

    // Separate pending & completed, sorting pending by nearest deadline ascending
    const allPending = assignments.filter((a) => !a.completed);
    const allCompleted = assignments.filter((a) => a.completed);

    const visiblePending = allPending
      .filter(matchesFilter)
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());

    const visibleCompleted = allCompleted
      .filter(matchesFilter)
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());

    // Stats (global, unfiltered so student always sees true workload)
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

  // Event Listeners
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearError();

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

    const editingId = editingIdInput.value;
    if (editingId) {
      const target = assignments.find((a) => a.id === editingId);
      if (target) {
        target.subject = subject;
        target.details = details;
        target.deadline = deadlineDate.toISOString();
      }
    } else {
      assignments.push({
        id: crypto.randomUUID ? crypto.randomUUID() : `a-${Date.now()}-${Math.random()}`,
        subject,
        details,
        deadline: deadlineDate.toISOString(),
        completed: false,
      });
    }

    saveAssignments();
    resetForm();
    render();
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

  clearCompletedBtn.addEventListener('click', () => {
    assignments = assignments.filter((a) => !a.completed);
    saveAssignments();
    render();
  });

  // Init
  loadAssignments();
  setDefaultDate();
  render();
})();
