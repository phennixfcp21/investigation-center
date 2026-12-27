const $ = (selector) => document.querySelector(selector);
const state = { user: null, cases: [], currentCase: null };

const labels = {
  status: { pending: "En attente", active: "En cours", paused: "En pause", completed: "Terminée", archived: "Archivée" },
  priority: { low: "Basse", normal: "Normale", high: "Haute", urgent: "Urgente" },
  danger: { low: "Faible", medium: "Modérée", high: "Élevée", critical: "Critique" },
  importance: { low: "Faible", normal: "Normale", high: "Élevée", critical: "Critique" }
};

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[c]));
}

function toast(message, type = "success") {
  const el = $("#toast");
  el.textContent = message;
  el.className = `toast show ${type}`;
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => el.className = "toast", 3200);
}

function showError(target, message) {
  const el = $(target);
  if (el) el.textContent = message || "";
}

function setSignedIn(user) {
  state.user = user;
  $("#auth-screen").classList.add("hidden");
  $("#app-screen").classList.remove("hidden");
  $("#user-email").textContent = user.email || "Compte Discord";
  $("#user-avatar").textContent = (user.email || "U").slice(0, 1).toUpperCase();
}

function setSignedOut() {
  state.user = null;
  $("#app-screen").classList.add("hidden");
  $("#auth-screen").classList.remove("hidden");
}

async function loadCases() {
  const { data, error } = await db
    .from("investigations")
    .select("*")
    .order("updated_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    toast("Impossible de charger les enquêtes : " + error.message, "error");
    return;
  }
  state.cases = data || [];
  renderDashboard();
  renderCases();
}

function progressFor(caseId) {
  const cached = state.progress || {};
  return cached[caseId] ?? 0;
}

async function loadProgress() {
  const { data, error } = await db.from("case_tasks").select("investigation_id,is_completed");
  if (error) {
    console.warn("Progression indisponible", error.message);
    state.progress = {};
    return;
  }
  const grouped = {};
  (data || []).forEach(task => {
    grouped[task.investigation_id] ||= { total: 0, done: 0 };
    grouped[task.investigation_id].total++;
    if (task.is_completed) grouped[task.investigation_id].done++;
  });
  state.progress = {};
  Object.entries(grouped).forEach(([id, value]) => {
    state.progress[id] = value.total ? Math.round(value.done / value.total * 100) : 0;
  });
}

function renderDashboard() {
  const cases = state.cases;
  $("#stat-total").textContent = cases.length;
  $("#stat-active").textContent = cases.filter(c => c.status === "active").length;
  $("#stat-completed").textContent = cases.filter(c => c.status === "completed").length;
  $("#stat-urgent").textContent = cases.filter(c => c.priority === "urgent" && c.status !== "completed" && c.status !== "archived").length;
  $("#nav-case-count").textContent = cases.length;

  const recent = cases.slice(0, 5);
  $("#recent-list").innerHTML = recent.length ? recent.map(caseRow).join("") :
    `<div class="empty-state"><strong>Aucune enquête pour le moment</strong><span>Crée ton premier dossier pour commencer.</span></div>`;
}

function caseRow(c) {
  const pct = progressFor(c.id);
  return `<button class="case-row" data-open-case="${c.id}">
    <span class="case-ref">${escapeHTML(c.reference || "ENQ")}</span>
    <span class="case-row-main"><strong>${escapeHTML(c.title)}</strong><small>${escapeHTML(c.description || "Aucune description")}</small></span>
    <span class="pill status-${c.status}">${labels.status[c.status] || c.status}</span>
    <span class="row-progress"><span class="progress-track"><i style="width:${pct}%"></i></span><small>${pct}%</small></span>
    <span class="priority priority-${c.priority}">${labels.priority[c.priority] || c.priority}</span>
  </button>`;
}

function renderCases() {
  const query = ($("#search-cases").value || "").trim().toLowerCase();
  const status = $("#filter-status").value;
  const priority = $("#filter-priority").value;
  const filtered = state.cases.filter(c =>
    (!query || `${c.reference} ${c.title} ${c.description}`.toLowerCase().includes(query)) &&
    (!status || c.status === status) &&
    (!priority || c.priority === priority)
  );
  $("#all-cases").innerHTML = filtered.length ? filtered.map(c => {
    const pct = progressFor(c.id);
    return `<article class="case-card">
      <div class="case-card-top"><span class="case-ref">${escapeHTML(c.reference || "ENQ")}</span><span class="pill status-${c.status}">${labels.status[c.status] || c.status}</span></div>
      <h3>${escapeHTML(c.title)}</h3>
      <p>${escapeHTML(c.description || "Aucune description renseignée.")}</p>
      <div class="card-meta"><span class="priority priority-${c.priority}">● ${labels.priority[c.priority] || c.priority}</span><span class="muted">Danger : ${labels.danger[c.danger_level] || c.danger_level}</span></div>
      <div class="progress-label"><span>Progression</span><strong>${pct}%</strong></div>
      <div class="progress-track"><span style="width:${pct}%"></span></div>
      <button class="btn btn-card" data-open-case="${c.id}">Ouvrir le dossier <span>→</span></button>
    </article>`;
  }).join("") : `<div class="empty-state full-empty"><strong>Aucun résultat</strong><span>Modifie tes filtres ou crée une nouvelle enquête.</span></div>`;
}

function switchView(view) {
  const dashboard = view === "dashboard";
  $("#dashboard-view").classList.toggle("hidden", !dashboard);
  $("#investigations-view").classList.toggle("hidden", dashboard);
  document.querySelectorAll(".nav-item[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === view));
  $("#page-title").textContent = dashboard ? "Tableau de bord" : "Enquêtes";
  $("#page-eyebrow").textContent = dashboard ? "VUE D'ENSEMBLE" : "GESTION DES DOSSIERS";
}

function openCaseForm(c = null) {
  $("#case-form").reset();
  $("#case-id").value = c?.id || "";
  $("#case-dialog-title").textContent = c ? "Modifier l'enquête" : "Nouvelle enquête";
  $("#case-title").value = c?.title || "";
  $("#case-description").value = c?.description || "";
  $("#case-danger").value = c?.danger_level || "low";
  $("#case-importance").value = c?.importance || "normal";
  $("#case-priority").value = c?.priority || "normal";
  $("#case-status").value = c?.status || "pending";
  showError("#case-error", "");
  $("#case-dialog").showModal();
}

async function saveCase(event) {
  event.preventDefault();
  const id = $("#case-id").value;
  const payload = {
    title: $("#case-title").value.trim(),
    description: $("#case-description").value.trim(),
    danger_level: $("#case-danger").value,
    importance: $("#case-importance").value,
    priority: $("#case-priority").value,
    status: $("#case-status").value,
    updated_at: new Date().toISOString()
  };
  if (!payload.title) return;
  let result;
  if (id) {
    result = await db.from("investigations").update(payload).eq("id", id);
  } else {
    payload.created_by = state.user.id;
    payload.reference = `ENQ-${Date.now().toString().slice(-8)}`;
    result = await db.from("investigations").insert(payload);
  }
  if (result.error) {
    showError("#case-error", result.error.message);
    return;
  }
  $("#case-dialog").close();
  toast(id ? "Enquête mise à jour." : "Enquête créée.");
  await refreshAll();
}

async function openCase(id) {
  const c = state.cases.find(item => item.id === id);
  if (!c) return;
  state.currentCase = c;
  $("#detail-reference").textContent = c.reference || "DOSSIER";
  $("#detail-title").textContent = c.title;
  $("#detail-description").textContent = c.description || "Aucune description.";
  $("#detail-badges").innerHTML = `
    <span class="pill status-${c.status}">${labels.status[c.status]}</span>
    <span class="priority priority-${c.priority}">Priorité : ${labels.priority[c.priority]}</span>
    <span class="pill neutral">Danger : ${labels.danger[c.danger_level]}</span>
    <span class="pill neutral">Importance : ${labels.importance[c.importance]}</span>`;
  $("#detail-dialog").showModal();
  await loadCaseDetails();
}

async function loadCaseDetails() {
  const id = state.currentCase.id;
  const [tasksRes, notesRes, filesRes] = await Promise.all([
    db.from("case_tasks").select("*").eq("investigation_id", id).order("created_at"),
    db.from("case_notes").select("*").eq("investigation_id", id).order("created_at", { ascending: false }),
    db.from("case_attachments").select("*").eq("investigation_id", id).order("created_at", { ascending: false })
  ]);
  if (tasksRes.error || notesRes.error || filesRes.error) {
    showError("#detail-error", [tasksRes.error, notesRes.error, filesRes.error].filter(Boolean).map(e => e.message).join(" · "));
    return;
  }
  const tasks = tasksRes.data || [];
  const done = tasks.filter(t => t.is_completed).length;
  const pct = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  $("#detail-progress").textContent = `${pct}%`;
  $("#detail-progress-bar").style.width = `${pct}%`;
  $("#task-list").innerHTML = tasks.length ? tasks.map(t => `
    <div class="task-item ${t.is_completed ? "is-done" : ""}">
      <label><input type="checkbox" data-task-toggle="${t.id}" ${t.is_completed ? "checked" : ""}><span>${escapeHTML(t.title)}</span></label>
      <button class="mini-delete" data-delete-task="${t.id}" title="Supprimer la tâche">×</button>
    </div>`).join("") : `<p class="muted small-empty">Aucune tâche ajoutée.</p>`;
  $("#note-list").innerHTML = notesRes.data.length ? notesRes.data.map(n => `
    <article class="note-item"><p>${escapeHTML(n.content)}</p><small>${new Date(n.created_at).toLocaleString("fr-FR")}</small></article>`).join("") : `<p class="muted small-empty">Aucune note pour le moment.</p>`;
  $("#attachment-list").innerHTML = filesRes.data.length ? filesRes.data.map(f => `
    <div class="attachment-item"><span>▧ ${escapeHTML(f.file_name)}</span><button class="text-button" data-download-file="${escapeHTML(f.object_path)}">Télécharger</button></div>`).join("") : `<p class="muted small-empty">Aucun fichier ajouté.</p>`;
  state.progress ||= {};
  state.progress[id] = pct;
}

async function addTask(event) {
  event.preventDefault();
  const title = $("#task-title").value.trim();
  if (!title || !state.currentCase) return;
  const { error } = await db.from("case_tasks").insert({
    investigation_id: state.currentCase.id, title, created_by: state.user.id
  });
  if (error) return showError("#detail-error", error.message);
  $("#task-form").reset();
  await loadCaseDetails(); await refreshAll(false);
}

async function toggleTask(id, checked) {
  const { error } = await db.from("case_tasks").update({ is_completed: checked }).eq("id", id);
  if (error) return toast(error.message, "error");
  await loadCaseDetails(); await refreshAll(false);
}

async function deleteTask(id) {
  if (!confirm("Supprimer cette tâche ?")) return;
  const { error } = await db.from("case_tasks").delete().eq("id", id);
  if (error) return toast(error.message, "error");
  await loadCaseDetails(); await refreshAll(false);
}

async function addNote(event) {
  event.preventDefault();
  const content = $("#note-content").value.trim();
  if (!content || !state.currentCase) return;
  const { error } = await db.from("case_notes").insert({
    investigation_id: state.currentCase.id, content, author_id: state.user.id
  });
  if (error) return showError("#detail-error", error.message);
  $("#note-form").reset();
  await loadCaseDetails();
}

async function uploadAttachment(event) {
  event.preventDefault();
  const file = $("#attachment-file").files[0];
  if (!file || !state.currentCase) return;
  // Limite de précaution pour le prototype : 10 Mo par fichier.
  if (file.size > 10 * 1024 * 1024) return showError("#detail-error", "Fichier trop volumineux (maximum 10 Mo).");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${state.currentCase.id}/${Date.now()}-${safeName}`;
  const { error: uploadError } = await db.storage.from("case-files").upload(path, file);
  if (uploadError) return showError("#detail-error", uploadError.message);
  const { error: metaError } = await db.from("case_attachments").insert({
    investigation_id: state.currentCase.id,
    file_name: file.name,
    object_path: path,
    mime_type: file.type || "application/octet-stream",
    size_bytes: file.size,
    uploaded_by: state.user.id
  });
  if (metaError) {
    await db.storage.from("case-files").remove([path]);
    return showError("#detail-error", metaError.message);
  }
  $("#attachment-form").reset();
  toast("Fichier ajouté.");
  await loadCaseDetails();
}

async function downloadAttachment(path) {
  const { data, error } = await db.storage.from("case-files").createSignedUrl(path, 60);
  if (error) return toast(error.message, "error");
  window.open(data.signedUrl, "_blank", "noopener");
}

async function deleteCurrentCase() {
  if (!state.currentCase || !confirm("Supprimer définitivement ce dossier et ses tâches, notes et références de fichiers ?")) return;
  const { error } = await db.from("investigations").delete().eq("id", state.currentCase.id);
  if (error) return showError("#detail-error", error.message);
  $("#detail-dialog").close();
  toast("Dossier supprimé.");
  await refreshAll();
}

async function archiveCurrentCase() {
  if (!state.currentCase) return;
  const { error } = await db.from("investigations").update({ status: "archived", updated_at: new Date().toISOString() }).eq("id", state.currentCase.id);
  if (error) return showError("#detail-error", error.message);
  $("#detail-dialog").close();
  toast("Dossier archivé.");
  await refreshAll();
}

async function refreshAll(loadDetails = true) {
  await loadCases();
  await loadProgress();
  renderDashboard();
  renderCases();
  if (loadDetails && state.currentCase && $("#detail-dialog").open) await loadCaseDetails();
}

function bindEvents() {
  $("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#auth-error", "");
    const { error } = await db.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#password").value });
    if (error) showError("#auth-error", error.message);
  });

  $("#discord-login").addEventListener("click", async () => {
    showError("#auth-error", "");
    const { error } = await db.auth.signInWithOAuth({
      provider: "discord",
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
    if (error) showError("#auth-error", error.message);
  });

  $("#logout").addEventListener("click", async () => { await db.auth.signOut(); });
  document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => switchView(b.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => switchView(b.dataset.go)));
  $("#new-case-top").addEventListener("click", () => openCaseForm());
  $("#new-case-list").addEventListener("click", () => openCaseForm());
  $("#case-form").addEventListener("submit", saveCase);
  $("#search-cases").addEventListener("input", renderCases);
  $("#filter-status").addEventListener("change", renderCases);
  $("#filter-priority").addEventListener("change", renderCases);
  $("#refresh-dashboard").addEventListener("click", () => refreshAll());
  $("#task-form").addEventListener("submit", addTask);
  $("#note-form").addEventListener("submit", addNote);
  $("#attachment-form").addEventListener("submit", uploadAttachment);
  $("#edit-current-case").addEventListener("click", () => { const c = state.currentCase; $("#detail-dialog").close(); openCaseForm(c); });
  $("#delete-current-case").addEventListener("click", deleteCurrentCase);
  $("#archive-current-case").addEventListener("click", archiveCurrentCase);

  document.addEventListener("click", (event) => {
    const opener = event.target.closest("[data-open-case]");
    if (opener) openCase(opener.dataset.openCase);
    const closer = event.target.closest("[data-close]");
    if (closer) $("#" + closer.dataset.close).close();
    const del = event.target.closest("[data-delete-task]");
    if (del) deleteTask(del.dataset.deleteTask);
    const download = event.target.closest("[data-download-file]");
    if (download) downloadAttachment(download.dataset.downloadFile);
  });

  document.addEventListener("change", (event) => {
    const checkbox = event.target.closest("[data-task-toggle]");
    if (checkbox) toggleTask(checkbox.dataset.taskToggle, checkbox.checked);
  });
}

async function init() {
  if (!window.db) {
    showError("#auth-error", "Connexion à Supabase impossible. Vérifie supabase.js et ta connexion.");
    return;
  }
  bindEvents();
  const { data: { session } } = await db.auth.getSession();
  if (session?.user) {
    setSignedIn(session.user);
    await refreshAll();
  } else {
    setSignedOut();
  }
  db.auth.onAuthStateChange(async (_event, session) => {
    if (session?.user) {
      setSignedIn(session.user);
      await refreshAll();
    } else {
      setSignedOut();
    }
  });
}

document.addEventListener("DOMContentLoaded", init);
