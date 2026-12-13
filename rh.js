// alo.ht — the briques after hiring, inside the employer space: Personnel (Gérer, Développer, Partir), Paie (Payer), Organisation (entities and rules).
// Loaded after employeur.js and outils.js. The database (supabase-update-16.sql) checks every right; the screen only follows it.
// Salaries are shown only to the account owner. Pay preparation is an estimate to check and export: alo.ht never pays anyone.

let STAFF = [], UNITS = [], SCOPE = { role: null, unit_id: null, unit_name: null }, ORG_RULES = {}, EMPD = {}, PAYRUNS = [], PAYDRAFT = null, TALENT = null;
let STAFF_F = { q: "", unit: "", status: "actif" }, STAFF_FORM = false, STAFF_IMPORT = false, UNIT_EDIT = null;
const EMP_CONTRACTS = { cdi: "CDI", cdd: "CDD", consultant: "Consultant(e)", stage: "Stage", fonctionnaire: "Fonctionnaire", autre: "Autre" };
const EMP_ST = { actif: "Actif", depart: "Départ en cours", parti: "Parti(e)" };
const EMP_TONE = { actif: "s-ok", depart: "s-warn", parti: "s-sent" };
const UNIT_KIND = { direction: "Direction", departement: "Département", service: "Service", projet: "Projet", entite: "Entité" };
const LEAVE_REASONS = { demission: "Démission", fin_contrat: "Fin de contrat", licenciement: "Licenciement", retraite: "Retraite", mutation: "Mutation", autre: "Autre" };
const EV_KIND = { arrivee: "Arrivée", note: "Note", mouvement: "Mouvement", evaluation: "Évaluation", formation: "Formation", document: "Document", depart: "Départ", retour: "Retour" };
const REVIEW_CRIT = ["Qualité du travail", "Fiabilité", "Travail en équipe", "Initiative"];
const SECTORS = { entreprise: "Entreprise", etat: "Administration publique", ong: "ONG ou organisation internationale" };
// Templates to adapt, never legal advice: legal durations stay empty until the organization fills them in.
const RULE_TEMPLATES = {
  entreprise: { review_frequency: "annuelle", evaluators_min: 1, coi_required: false,
    onboarding_checklist: ["Contrat signé", "Pièce d’identité et NIF", "Coordonnées bancaires", "Poste de travail et accès", "Présentation à l’équipe"],
    exit_checklist: ["Restitution du matériel et des badges", "Fermeture des accès", "Passation des dossiers", "Solde de tout compte avec la paie", "Certificat de travail remis"] },
  etat: { review_frequency: "annuelle", evaluators_min: 3, coi_required: true,
    onboarding_checklist: ["Acte de nomination ou contrat", "Pièce d’identité et NIF", "Prise de fonction signée", "Accès et matériel", "Présentation au service"],
    exit_checklist: ["Restitution du matériel", "Fermeture des accès", "Passation des dossiers", "Transmission au service de la paie", "Attestation de service remise"] },
  ong: { review_frequency: "semestrielle", evaluators_min: 3, coi_required: true,
    onboarding_checklist: ["Contrat et termes de référence signés", "Code de conduite signé", "Politique de protection signée", "Pièce d’identité et coordonnées bancaires", "Accès et matériel"],
    exit_checklist: ["Restitution du matériel", "Fermeture des accès", "Rapport de fin de mission", "Solde avec la comptabilité", "Certificat de travail remis"] },
};
const ownerAll = () => SCOPE.role === "proprietaire" && !SCOPE.unit_id;
const manageAll = () => ["proprietaire", "recruteur"].includes(SCOPE.role) && !SCOPE.unit_id;
const unitName = (id) => (UNITS.find((u) => u.id === id) || {}).name || "";
const lines = (s) => String(s || "").split("\n").map((z) => z.trim()).filter(Boolean);

// ---------- Data ----------
async function loadRH() {
  if (DEMO) return demoRH();
  if (!has("personnel") && !has("paie") && !has("entites")) return;
  const opt = (fn, d) => rpc(fn).catch((e) => { if (e && ["PGRST202", "42883"].includes(e.code)) return d; console.warn(e); LOAD_ERR.push("le personnel"); return d; });
  const [s, u, st, r] = await Promise.all([opt("my_unit_scope", []), opt("units_list", []), opt("employees_list", []), opt("rules_get", {})]);
  SCOPE = (s || [])[0] || { role: ROLE, unit_id: null }; UNITS = u || []; STAFF = st || []; ORG_RULES = r || {};
}
async function loadEmployee(id) {
  if (DEMO) { EMPD[id] = EMPD[id] || demoEmployee(id); return; }
  try { EMPD[id] = await rpc("employee_get", { p_id: id }); } catch (e) { console.warn(e); EMPD[id] = null; }
}

// ---------- Personnel: the list ----------
function staffPage() {
  if (!has("personnel")) return pilotUpsell("personnel");
  const f = STAFF_F, q = norm(f.q);
  const list = STAFF.filter((e) => (!f.status || e.status === f.status) && (!f.unit || e.unit_id === f.unit) && (!q || norm(`${e.person_name} ${e.role_title} ${(e.skills || []).join(" ")}`).includes(q)));
  const n = (st) => STAFF.filter((e) => e.status === st).length;
  return `<section class="ap-card"><div class="ew-sec-head"><h2>${t("Personnel")} <span class="cnt">${n("actif")}</span></h2>
      ${can("gerer") ? `<div class="row"><button class="btn" type="button" data-rh="staff-form">${t("Ajouter une personne")}</button>${manageAll() ? `<button class="linkbtn" type="button" data-rh="staff-import">${t("Importer une liste")}</button>` : ""}</div>` : ""}</div>
      ${SCOPE.unit_id ? `<p class="hint-l">${t("Vous voyez")} : <b>${x(SCOPE.unit_name || unitName(SCOPE.unit_id))}</b> ${t("et ses sous-unités.")}</p>` : ""}
      <div class="ew-tools"><input class="ew-search" type="search" placeholder="${t("Nom, poste ou compétence")}" value="${x(f.q)}" data-staff="q" />
        ${UNITS.length ? `<select data-staff="unit"><option value="">${t("Toutes les unités")}</option>${UNITS.map((u) => `<option value="${u.id}" ${f.unit === u.id ? "selected" : ""}>${x(u.name)}</option>`).join("")}</select>` : ""}
        <select data-staff="status"><option value="">${t("Tous")}</option>${Object.entries(EMP_ST).map(([k, l]) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${t(l)} (${n(k)})</option>`).join("")}</select></div>
      ${STAFF_FORM ? staffForm() : ""}${STAFF_IMPORT ? staffImport() : ""}
      ${list.map((e) => `<a class="rh-row" href="#employe-${e.id}"><div><b>${x(e.person_name)}</b><span>${x(e.role_title || "—")}${e.unit_id ? " · " + x(unitName(e.unit_id)) : ""} · ${t(EMP_CONTRACTS[e.contract_type] || e.contract_type)}${e.start_date ? ` · ${t("depuis le")} ${fmt(e.start_date)}` : ""}</span></div>
          <span class="st ${EMP_TONE[e.status]}">${t(EMP_ST[e.status])}</span></a>`).join("") || `<p class="hint-l">${t(STAFF.length ? "Aucune personne ne correspond à ces filtres." : "Aucune personne pour l’instant. Chaque embauche confirmée arrive ici automatiquement.")}</p>`}
    </section>
    ${manageAll() ? talentCard() : ""}`;
}
function unitOptions(sel, blank = "Toute l’organisation") {
  return `${SCOPE.unit_id ? "" : `<option value="">${t(blank)}</option>`}${UNITS.map((u) => `<option value="${u.id}" ${sel === u.id ? "selected" : ""}>${x(u.name)}</option>`).join("")}`;
}
function staffForm(e) {
  e = e || {};
  return `<form class="rh-form" data-rhf="${e.id ? "emp-edit" : "emp-new"}" ${e.id ? `data-id="${e.id}"` : ""}>
    ${e.id ? "" : `<h3>${t("Ajouter une personne")}</h3>`}
    <div class="two"><label class="field"><span>${t("Nom complet")}</span><input name="person_name" required minlength="2" maxlength="160" value="${x(e.person_name)}" autocomplete="off" /></label>
      <label class="field"><span>${t("Poste")}</span><input name="role_title" maxlength="160" value="${x(e.role_title)}" /></label></div>
    <div class="three-f">
      <label class="field"><span>${t("Unité")}</span><select name="unit_id">${unitOptions(e.unit_id)}</select></label>
      <label class="field"><span>${t("Type de contrat")}</span><select name="contract_type">${Object.entries(EMP_CONTRACTS).map(([k, l]) => `<option value="${k}" ${e.contract_type === k ? "selected" : ""}>${t(l)}</option>`).join("")}</select></label>
      <label class="field"><span>${t("Responsable (e-mail)")}</span><input name="manager_email" type="email" maxlength="160" value="${x(e.manager_email)}" /></label></div>
    <div class="two"><label class="field"><span>${t("Date d’arrivée")}</span><input name="start_date" type="date" value="${x(e.start_date || "")}" /></label>
      <label class="field"><span>${t("Fin prévue (facultatif)")}</span><input name="end_date" type="date" value="${x(e.end_date || "")}" /></label></div>
    <div class="two"><label class="field"><span>${t("E-mail")}</span><input name="email" type="email" maxlength="160" value="${x(e.email)}" autocomplete="off" /></label>
      <label class="field"><span>${t("Téléphone")}</span><input name="phone" type="tel" maxlength="40" value="${x(e.phone)}" autocomplete="off" /></label></div>
    <label class="field"><span>${t("Compétences (séparées par des virgules)")}</span><input name="skills" maxlength="500" value="${x((e.skills || []).join(", "))}" /></label>
    <p class="ap-err" hidden></p>
    <div class="row"><button class="btn" type="submit">${t("Enregistrer")}</button>${e.id ? "" : `<button class="btn btn-plain" type="button" data-rh="staff-form">${t("Annuler")}</button>`}</div></form>`;
}
function staffImport() {
  return `<form class="rh-form" data-rhf="emp-import"><h3>${t("Importer une liste")}</h3>
    <label class="field"><span>${t("Une ligne par personne : nom ; poste ; unité ; e-mail ; téléphone ; date d’arrivée (AAAA-MM-JJ)")}</span><textarea name="rows" rows="6" required></textarea></label>
    <p class="hint-l">${t("Les unités sont reconnues par leur nom exact. Les salaires ne s’importent pas : saisissez-les sur chaque fiche.")}</p>
    <p class="ap-err" hidden></p><div class="row"><button class="btn" type="submit">${t("Importer")}</button><button class="btn btn-plain" type="button" data-rh="staff-import">${t("Annuler")}</button></div></form>`;
}
function talentCard() {
  return `<section class="ap-card"><h2>${t("Talents internes")}</h2>
    <p class="hint-l">${t("Cherchez dans toutes les unités avant de recruter à l’extérieur. Seules les personnes qui ont accepté la mobilité interne apparaissent.")}</p>
    <form class="ew-tools" data-rhf="talent"><input class="ew-search" name="q" type="search" placeholder="${t("Poste ou compétence")}" /><button class="btn btn-plain" type="submit">${t("Rechercher")}</button></form>
    ${TALENT ? (TALENT.length ? TALENT.map((p) => `<a class="rh-row" href="#employe-${p.id}"><div><b>${x(p.person_name)}</b><span>${x(p.role_title)}${p.unit_id ? " · " + x(unitName(p.unit_id)) : ""}${(p.skills || []).length ? " · " + x(p.skills.slice(0, 4).join(", ")) : ""}</span></div></a>`).join("")
      : `<p class="hint-l">${t("Personne ne correspond pour l’instant.")}</p>`) : ""}</section>`;
}

// ---------- One person ----------
const EMP_TABS = [["fiche", "Fiche"], ["developpement", "Développement"], ["documents", "Documents"], ["historique", "Historique"], ["depart", "Départ"]];
function employeePage(r) {
  if (!has("personnel")) return pilotUpsell("personnel");
  const e = EMPD[r.id];
  if (e === undefined) return `<p class="hint-l">${t("Chargement…")}</p>`;
  if (e === null) return `<section class="ap-card"><p class="ap-err">${t("Cette fiche n’a pas pu être chargée.")}</p><a class="link" href="#personnel">← ${t("Personnel")}</a></section>`;
  const tab = EMP_TABS.find((z) => z[0] === r.tab) ? r.tab : "fiche";
  return `<div class="ew-ws-head"><p class="em-back"><a class="link" href="#personnel">← ${t("Personnel")}</a></p>
      <h1>${x(e.person_name)}</h1><p class="spp-title">${x(e.role_title || "—")}${e.unit_name ? " · " + x(e.unit_name) : ""} · <span class="st ${EMP_TONE[e.status]}">${t(EMP_ST[e.status])}</span></p></div>
    <nav class="ew-tabs">${EMP_TABS.map(([id, l]) => `<a href="#employe-${e.id}-${id}" class="${tab === id ? "on" : ""}">${t(l)}</a>`).join("")}</nav>
    ${({ fiche: empFiche, developpement: empDevelop, documents: empDocs, historique: empHistory, depart: empExit }[tab])(e)}`;
}
function empFiche(e) {
  const p = e.pay || {};
  return `<section class="ap-card"><h2>${t("Fiche")}</h2>${can("gerer") && e.status !== "parti" ? staffForm(e) : `<dl class="rh-dl">
      <dt>${t("Poste")}</dt><dd>${x(e.role_title || "—")}</dd><dt>${t("Contrat")}</dt><dd>${t(EMP_CONTRACTS[e.contract_type])}</dd>
      <dt>${t("Arrivée")}</dt><dd>${e.start_date ? fmt(e.start_date) : "—"}</dd><dt>${t("Responsable")}</dt><dd>${x(e.manager_email || "—")}</dd></dl>`}
      ${e.application_id ? `<p class="hint-l">${t("Fiche créée depuis l’embauche confirmée : rien n’a été ressaisi.")}</p>` : ""}</section>
    ${"pay" in e ? `<section class="ap-card"><h2>${t("Rémunération")}</h2><p class="hint-l">${t("Visible seulement par le propriétaire du compte. Sert à préparer la paie.")}</p>
      <form class="rh-form" data-rhf="pay-set" data-id="${e.id}"><div class="three-f">
        <label class="field"><span>${t("Type")}</span><select name="pay_kind"><option value="salaire" ${p.pay_kind !== "honoraires" ? "selected" : ""}>${t("Salaire")}</option><option value="honoraires" ${p.pay_kind === "honoraires" ? "selected" : ""}>${t("Honoraires (consultant)")}</option></select></label>
        <label class="field"><span>${t("Brut mensuel")}</span><input name="gross" inputmode="decimal" value="${p.gross ?? ""}" autocomplete="off" /></label>
        <label class="field"><span>${t("Devise")}</span><select name="currency"><option ${p.currency !== "USD" ? "selected" : ""}>HTG</option><option ${p.currency === "USD" ? "selected" : ""}>USD</option></select></label></div>
        <label class="field"><span>${t("Allocations mensuelles (facultatif)")}</span><input name="allowances" inputmode="decimal" value="${p.allowances || ""}" autocomplete="off" /></label>
        <p class="ap-err" hidden></p><button class="btn btn-plain" type="submit">${t("Enregistrer la rémunération")}</button></form></section>` : ""}
    ${can("gerer") && e.status === "actif" ? `<section class="ap-card"><h2>${t("Mobilité interne")}</h2>
      ${e.mobility_ok ? `<p>${t("Ouvert(e) à la mobilité interne depuis le")} ${fmt(e.mobility_consent_at)}.</p><button class="btn btn-plain" type="button" data-rh="mob-off" data-id="${e.id}">${t("Retirer de la mobilité interne")}</button>`
        : `<form class="rh-form" data-rhf="mob-on" data-id="${e.id}"><label class="pq-consent"><input type="checkbox" name="agreed" required /><span>${t("La personne a donné son accord pour être proposée sur d’autres postes de l’organisation.")}</span></label>
           <p class="ap-err" hidden></p><button class="btn btn-plain" type="submit">${t("Ouvrir à la mobilité interne")}</button></form>`}</section>` : ""}`;
}
function empDevelop(e) {
  const r = e.reviews || [], tr = e.trainings || [], avg = (s) => { const v = (s || []).map((z) => +z.score).filter(Boolean); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "—"; };
  return `<section class="ap-card"><h2>${t("Évaluations")}</h2>
      ${r.map((v) => `<div class="rh-rev"><div class="em-job-top"><div><b>${x(v.period)}</b><span>${x(v.reviewer_email || "")} · ${fmt(v.created_at)}</span></div><span class="rh-avg">${avg(v.scores)} / 5</span></div>
        <ul class="rh-scores">${(v.scores || []).map((s) => `<li><span>${x(t(s.criterion))}</span><b>${s.score} / 5</b>${s.comment ? `<small>${x(s.comment)}</small>` : ""}</li>`).join("")}</ul>
        ${v.strengths ? `<p><b>${t("Points forts")}</b> ${x(v.strengths)}</p>` : ""}${v.improvements ? `<p><b>${t("À améliorer")}</b> ${x(v.improvements)}</p>` : ""}
        ${v.objectives ? `<p><b>${t("Objectifs")}</b> ${x(v.objectives)}</p>` : ""}${v.training_needs ? `<p><b>${t("Besoins de formation")}</b> ${x(v.training_needs)}</p>` : ""}</div>`).join("") || `<p class="hint-l">${t("Aucune évaluation pour l’instant.")}</p>`}
      ${e.status !== "parti" ? `${xpButton("xp-rev-" + e.id, t("Nouvelle évaluation"))}<div class="xp" id="xp-rev-${e.id}" ${xpOpen("xp-rev-" + e.id) ? "" : "hidden"}>
        <form class="rh-form" data-rhf="review" data-id="${e.id}"><label class="field"><span>${t("Période évaluée")}</span><input name="period" required maxlength="40" placeholder="${t("Ex. Année 2026")}" /></label>
          ${REVIEW_CRIT.map((c, i) => `<div class="rh-crit"><span>${t(c)}</span><select name="s${i}"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option>${n}</option>`).join("")}</select><input name="c${i}" maxlength="300" placeholder="${t("Commentaire (facultatif)")}" /></div>`).join("")}
          <label class="field"><span>${t("Points forts")}</span><textarea name="strengths" rows="2" maxlength="1000"></textarea></label>
          <label class="field"><span>${t("À améliorer")}</span><textarea name="improvements" rows="2" maxlength="1000"></textarea></label>
          <label class="field"><span>${t("Objectifs pour la prochaine période")}</span><textarea name="objectives" rows="2" maxlength="1000"></textarea></label>
          <label class="field"><span>${t("Besoins de formation")}</span><textarea name="training_needs" rows="2" maxlength="1000"></textarea></label>
          <p class="ap-err" hidden></p><button class="btn" type="submit">${t("Enregistrer l’évaluation")}</button></form></div>` : ""}</section>
    <section class="ap-card"><h2>${t("Formations")}</h2>
      ${tr.map((z) => `<div class="cf-item"><div class="cf-main"><b>${x(z.title)}</b><small>${x(z.provider || "")}${z.on_date ? " · " + fmt(z.on_date) : ""}</small></div>
        ${z.status === "prevue" && can("gerer") ? `<button class="btn btn-plain" type="button" data-rh="train-done" data-id="${e.id}" data-tid="${z.id}">${t("Marquer comme suivie")}</button>` : `<span class="st ${z.status === "suivie" ? "s-ok" : "s-sent"}">${t(z.status === "suivie" ? "Suivie" : z.status === "annulee" ? "Annulée" : "Prévue")}</span>`}</div>`).join("") || `<p class="hint-l">${t("Aucune formation pour l’instant.")}</p>`}
      ${can("gerer") && e.status !== "parti" ? `<form class="rh-form" data-rhf="training" data-id="${e.id}"><div class="three-f">
        <label class="field"><span>${t("Formation")}</span><input name="title" required minlength="2" maxlength="200" /></label>
        <label class="field"><span>${t("Organisme (facultatif)")}</span><input name="provider" maxlength="160" /></label>
        <label class="field"><span>${t("Date")}</span><input name="on_date" type="date" /></label></div>
        <p class="ap-err" hidden></p><button class="btn btn-plain" type="submit">${t("Ajouter")}</button></form>` : ""}</section>`;
}
function empDocs(e) {
  return `<section class="ap-card"><h2>${t("Documents")}</h2>
    ${(e.documents || []).map((d) => `<div class="cf-item"><div class="cf-main"><b>${x(d.label)}</b><small>${x(d.name)} · ${fmt(d.uploaded_at)}${d.uploaded_by_email ? " · " + x(d.uploaded_by_email) : ""}</small></div><button class="btn btn-plain" type="button" data-rh="doc-open" data-path="${x(d.path)}">${t("Ouvrir")}</button></div>`).join("") || `<p class="hint-l">${t("Aucun document pour l’instant.")}</p>`}
    ${can("gerer") ? `<form class="rh-form" data-rhf="doc" data-id="${e.id}"><div class="two">
      <label class="field"><span>${t("Nom du document")}</span><input name="label" maxlength="120" placeholder="${t("Ex. Contrat signé")}" /></label>
      <label class="field"><span>${t("Fichier (PDF ou photo, 10 Mo au plus)")}</span><input name="file" type="file" accept=".pdf,image/*" required /></label></div>
      <p class="hint-l">${t("Les documents restent privés : seules les personnes qui gèrent cette fiche y accèdent.")}</p>
      <p class="ap-err" hidden></p><button class="btn btn-plain" type="submit">${t("Ajouter le document")}</button></form>` : ""}</section>`;
}
function empHistory(e) {
  return `<section class="ap-card"><h2>${t("Historique")}</h2>
    ${(e.events || []).length ? `<ol class="ew-hist">${e.events.map((v) => `<li><span class="ew-hist-k">${t(EV_KIND[v.kind] || v.kind)}</span><div><b>${x(t(v.summary))}</b><small>${x(v.actor_email || t("Système"))} · ${fmtT(v.at)}</small></div></li>`).join("")}</ol>` : `<p class="hint-l">${t("Aucun événement pour l’instant.")}</p>`}
    ${can("gerer") ? `<form class="rh-form" data-rhf="note" data-id="${e.id}"><label class="field"><span>${t("Ajouter une note")}</span><textarea name="text" rows="2" maxlength="1000" required></textarea></label>
      <p class="ap-err" hidden></p><button class="btn btn-plain" type="submit">${t("Ajouter")}</button></form>` : ""}</section>`;
}
function empExit(e) {
  const d = e.departure;
  if (!d && e.status === "actif") return `<section class="ap-card"><h2>${t("Départ")}</h2>
    <p class="hint-l">${t("Le départ ouvre une liste d’étapes : matériel, accès, passation, solde, certificat. Le dossier reste conservé.")}</p>
    ${can("gerer") ? `<form class="rh-form" data-rhf="exit" data-id="${e.id}"><div class="two">
      <label class="field"><span>${t("Motif")}</span><select name="reason" required><option value="">—</option>${Object.entries(LEAVE_REASONS).map(([k, l]) => `<option value="${k}">${t(l)}</option>`).join("")}</select></label>
      <label class="field"><span>${t("Dernier jour")}</span><input name="last_day" type="date" required /></label></div>
      <label class="field"><span>${t("Note (facultatif)")}</span><textarea name="note" rows="2" maxlength="1000"></textarea></label>
      <p class="ap-err" hidden></p><button class="btn" type="submit">${t("Engager le départ")}</button></form>` : ""}</section>`;
  if (!d) return `<section class="ap-card"><h2>${t("Départ")}</h2><p class="hint-l">${t("Aucun départ enregistré.")}</p></section>`;
  const done = (d.tasks || []).filter((k) => k.done_at).length;
  return `<section class="ap-card"><div class="ew-sec-head"><h2>${t("Départ")}</h2><span class="st ${d.completed_at ? "s-sent" : "s-warn"}">${d.completed_at ? t("Terminé") : `${done} / ${(d.tasks || []).length}`}</span></div>
    <p>${t(LEAVE_REASONS[d.reason])} · ${t("dernier jour")} ${d.last_day ? fmt(d.last_day) : "—"}</p>${d.note ? `<p class="hint-l">${x(d.note)}</p>` : ""}
    <div class="ew-bar"><i style="width:${(d.tasks || []).length ? Math.round(done / d.tasks.length * 100) : 0}%"></i></div>
    <ul class="ew-tasks">${(d.tasks || []).map((k, i) => `<li class="${k.done_at ? "done" : ""}"><label><input type="checkbox" data-rhtask="${i}" data-id="${e.id}" ${k.done_at ? "checked" : ""} ${d.completed_at || !can("gerer") ? "disabled" : ""} /><span>${x(t(k.label))}</span></label>${k.done_at ? `<small>${x(k.done_by || "")} · ${fmt(k.done_at)}</small>` : ""}</li>`).join("")}</ul>
    <div class="row">
      <button class="btn btn-plain" type="button" data-rh="certificate" data-id="${e.id}">${t(d.certificate_issued_at ? "Imprimer le certificat de travail" : "Établir le certificat de travail")}</button>
      ${!d.completed_at && can("gerer") ? `<button class="btn" type="button" data-rh="exit-done" data-id="${e.id}" ${done < (d.tasks || []).length ? "disabled" : ""}>${t("Terminer le départ")}</button><button class="linkbtn" type="button" data-rh="exit-cancel" data-id="${e.id}">${t("Annuler le départ")}</button>` : ""}
    </div>${!d.completed_at && done < (d.tasks || []).length ? `<p class="hint-l">${t("Cochez toutes les étapes pour terminer le départ.")}</p>` : ""}</section>`;
}
function printCertificate(e) {
  const w = window.open("", "_blank"); if (!w) return alert(t("Autorisez les fenêtres pour imprimer le certificat."));
  const day = (v) => v ? new Date(String(v).length === 10 ? v + "T12:00:00" : v).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "…";
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Certificat de travail — ${esc(e.person_name)}</title>
    <style>body{font-family:Georgia,"Times New Roman",serif;color:#111;max-width:680px;margin:60px auto;padding:0 24px;line-height:1.7;font-size:16px}h1{font-size:22px;text-align:center;letter-spacing:.02em;margin-bottom:40px}.sig{margin-top:60px}.small{font-size:12px;color:#555;margin-top:40px}</style></head>
    <body><p>${esc(e.company || "")}</p><h1>Certificat de travail</h1>
    <p>Nous soussignés, ${esc(e.company || "…")}, certifions que <b>${esc(e.person_name)}</b> a travaillé dans notre organisation du ${day(e.start_date)} au ${day((e.departure || {}).last_day || e.end_date)}, en qualité de ${esc(e.role_title || "…")}${e.unit_name ? `, au sein de : ${esc(e.unit_name)}` : ""}.</p>
    <p>${esc(e.person_name)} nous quitte libre de tout engagement envers notre organisation.</p>
    <p>Ce certificat est délivré pour servir et valoir ce que de droit.</p>
    <p class="sig">Fait à ……………………, le ${day(new Date().toISOString())}<br><br>Nom, fonction et signature :</p>
    <p class="small">Document préparé avec alo.ht à partir des informations saisies par l’employeur. À vérifier, signer et cacheter par l’employeur.</p>
    <script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
}

// ---------- Paie (Payer): estimate, check, validate, export ----------
function payPage() {
  if (!has("paie")) return pilotUpsell("paie");
  if (!ownerAll()) return `<section class="ap-card"><h2>${t("Paie")}</h2><p class="hint-l">${t("La paie est réservée au propriétaire du compte.")}</p></section>`;
  const now = new Date(), def = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const D = PAYDRAFT, unconfirmed = !SALARY.confirmed;
  return `<section class="ap-card"><div class="ew-sec-head"><h2>${t("Préparer la paie")}</h2>${unconfirmed ? `<span class="ot-tag">${t("Estimation")}</span>` : ""}</div>
      <p class="hint-l">${t("alo.ht calcule une estimation du net à partir des salaires saisis et des taux en vigueur, puis l’exporte pour votre logiciel de paie ou votre comptable. Aucun paiement n’est effectué par alo.ht.")}</p>
      ${unconfirmed ? `<p class="hint-l">${t("Estimation — taux à confirmer.")}</p>` : ""}
      <form class="ew-tools" data-rhf="pay-prepare"><label class="ew-sel"><span>${t("Mois")}</span><input name="period" type="month" value="${x(D ? D.period : def)}" required /></label><button class="btn" type="submit">${t(D ? "Recalculer" : "Préparer")}</button></form>
      ${D ? payTable(D) : ""}</section>
    <section class="ap-card"><h2>${t("Mois préparés")}</h2>
      ${PAYRUNS.map((r) => `<div class="cf-item"><div class="cf-main"><b>${x(r.period)}</b><small>${(r.lines || []).length} ${t("personne(s)")} · ${r.status === "valide" ? `${t("validé le")} ${fmt(r.validated_at)} ${t("par")} ${x(r.validated_by_email || "")}` : t("brouillon")}</small></div>
        <div class="row"><button class="btn btn-plain" type="button" data-rh="pay-open" data-period="${x(r.period)}">${t("Ouvrir")}</button><button class="btn btn-plain" type="button" data-rh="pay-csv" data-period="${x(r.period)}">${t("Exporter (CSV)")}</button></div></div>`).join("") || `<p class="hint-l">${t("Aucun mois préparé pour l’instant.")}</p>`}</section>`;
}
function computeLine(l) {
  const rate = +SALARY.usd_htg || 0, toH = (v) => l.currency === "USD" ? (+v || 0) * rate : (+v || 0);
  const r = netSalary(toH(l.gross), SALARY, { allow: toH(l.allowances), contract: l.kind === "honoraires" });
  const ded = [...(r.irOn && r.taxMonth ? [{ name: "IRI", amount: r.taxMonth }] : []), ...r.contrib.filter((c) => c.on).map((c) => ({ name: c.name, amount: c.month })), ...(r.allowRet ? [{ name: "Retenue sur allocations", amount: r.allowRet }] : [])];
  return { ...l, gross_htg: Math.round(toH(l.gross)), allow_htg: Math.round(toH(l.allowances)), deductions: ded.map((d) => ({ ...d, amount: Math.round(d.amount) })), net: Math.round(r.net), missing: !(+l.gross > 0), beyond: !!r.beyond };
}
function payTable(D) {
  const L = D.lines.map(computeLine), tot = (k) => L.reduce((n, l) => n + (+l[k] || 0), 0), locked = D.status === "valide";
  return `<div class="em-table"><table class="rh-pay"><thead><tr><th>${t("Personne")}</th><th>${t("Brut")}</th><th>${t("Allocations")}</th><th>${t("Retenues estimées")}</th><th>${t("Net estimé")}</th></tr></thead><tbody>
    ${L.map((l, i) => `<tr class="${l.missing ? "rh-miss" : ""}"><td><b>${x(l.name)}</b><small>${x(l.role || "")} · ${t(l.kind === "honoraires" ? "Honoraires" : "Salaire")} · ${l.currency}</small></td>
      <td><input data-payi="${i}" data-k="gross" inputmode="decimal" value="${l.gross ?? ""}" ${locked ? "disabled" : ""} aria-label="${t("Brut")}" /></td>
      <td><input data-payi="${i}" data-k="allowances" inputmode="decimal" value="${l.allowances || ""}" ${locked || l.kind === "honoraires" ? "disabled" : ""} aria-label="${t("Allocations")}" /></td>
      <td>${l.deductions.map((d) => `<small>${x(d.name)} ${d.amount.toLocaleString("fr-FR")}</small>`).join("") || "—"}</td>
      <td><b>${l.missing ? "—" : l.net.toLocaleString("fr-FR") + " HTG"}</b>${l.beyond ? `<small class="rh-warn">${t("Au-delà du barème vérifié : à confirmer")}</small>` : ""}</td></tr>`).join("")}
    </tbody><tfoot><tr><th>${t("Total")}</th><th>${tot("gross_htg").toLocaleString("fr-FR")} HTG</th><th>${tot("allow_htg").toLocaleString("fr-FR")} HTG</th><th></th><th>${L.filter((l) => !l.missing).reduce((n, l) => n + l.net, 0).toLocaleString("fr-FR")} HTG</th></tr></tfoot></table></div>
    ${L.some((l) => l.missing) ? `<p class="hint-l">${t("Les lignes sans salaire brut ne sont pas calculées : saisissez-le ici ou sur la fiche.")}</p>` : ""}
    <p class="hint-l">${t("Montants en USD convertis au taux de référence BRH du")} ${x(SALARY.usd_date || "—")}. ${t("Les retenues suivent les taux de « Taux salariaux » ; vérifiez-les avec votre comptable.")}</p>
    <div class="row">${locked ? `<span class="st s-ok">${t("Validé")}</span>` : `<button class="btn btn-plain" type="button" data-rh="pay-save">${t("Enregistrer le brouillon")}</button><button class="btn" type="button" data-rh="pay-validate">${t("Valider ce mois")}</button>`}
      <button class="btn btn-plain" type="button" data-rh="pay-csv" data-period="${x(D.period)}">${t("Exporter (CSV)")}</button></div>`;
}
async function payPrepare(period) {
  const run = PAYRUNS.find((r) => r.period === period);
  if (run) { PAYDRAFT = { period, status: run.status, id: run.id, lines: run.lines.map((l) => ({ ...l })) }; return; }
  let inputs = DEMO ? demoPayInputs() : await rpc("pay_inputs");
  PAYDRAFT = { period, status: "brouillon", lines: (inputs || []).map((p) => ({ employee_id: p.employee_id, name: p.person_name, role: p.role_title, kind: p.pay_kind, currency: p.currency, gross: p.gross, allowances: +p.allowances || 0 })) };
}
function payCsv(period) {
  const D = PAYDRAFT && PAYDRAFT.period === period ? PAYDRAFT : (() => { const r = PAYRUNS.find((z) => z.period === period); return r && { period, lines: r.lines }; })();
  if (!D) return;
  const L = D.lines.map(computeLine), names = [...new Set(L.flatMap((l) => l.deductions.map((d) => d.name)))];
  csv(`paie-${period}`, [["Personne", "Poste", "Type", "Devise", "Brut", "Allocations", "Brut (HTG)", ...names, "Net estimé (HTG)"],
    ...L.map((l) => [l.name, l.role || "", l.kind, l.currency, l.gross ?? "", l.allowances || 0, l.gross_htg, ...names.map((n) => (l.deductions.find((d) => d.name === n) || {}).amount || 0), l.missing ? "" : l.net])]);
}

// ---------- Organisation: units, rules ----------
function orgPage() {
  const canUnits = has("entites"), canRules = has("personnel");
  if (!canUnits && !canRules) return pilotUpsell("entites");
  const R = ORG_RULES.settings || {}, sector = ORG_RULES.sector || "entreprise";
  const tree = (pid, depth) => UNITS.filter((u) => (u.parent_id || null) === pid).map((u) => `
    <div class="rh-unit" style="--d:${depth}"><div><b>${x(u.name)}</b><span>${t(UNIT_KIND[u.kind] || u.kind)} · ${u.people} ${t("personne(s)")}</span></div>
      ${ownerAll() ? `<div class="row"><button class="linkbtn" type="button" data-rh="unit-edit" data-id="${u.id}">${t("Modifier")}</button><button class="linkbtn" type="button" data-rh="unit-del" data-id="${u.id}">${t("Supprimer")}</button></div>` : ""}</div>
    ${UNIT_EDIT === u.id ? unitForm(u) : ""}${tree(u.id, depth + 1)}`).join("");
  return `${canUnits ? `<section class="ap-card"><div class="ew-sec-head"><h2>${t("Unités et entités")}</h2>${ownerAll() && UNIT_EDIT !== "new" ? `<button class="btn" type="button" data-rh="unit-edit" data-id="new">${t("Ajouter une unité")}</button>` : ""}</div>
      <p class="hint-l">${t("Directions, départements, projets ou entités publiques. Une personne limitée à une unité ne voit que cette unité et ce qui est en dessous.")}</p>
      ${UNIT_EDIT === "new" ? unitForm({}) : ""}
      ${tree(null, 0) || `<p class="hint-l">${t("Aucune unité pour l’instant : tout le personnel dépend directement de l’organisation.")}</p>`}
      ${ownerAll() && MEMBERS.length && UNITS.length ? `<h3>${t("Accès par unité")}</h3>
        ${MEMBERS.filter((m) => m.role !== "proprietaire").map((m) => `<div class="cf-item"><div class="cf-main"><b>${x(m.email)}</b><small>${t(ROLE_LABEL[m.role] || m.role)}</small></div>
          <select data-rhunit="${x(m.email)}" aria-label="${t("Unité")}"><option value="">${t("Toute l’organisation")}</option>${UNITS.map((u) => `<option value="${u.id}" ${m.unit_id === u.id ? "selected" : ""}>${x(u.name)}</option>`).join("")}</select></div>`).join("")}` : ""}</section>` : ""}
    ${canRules ? `<section class="ap-card"><h2>${t("Règles de l’organisation")}</h2>
      <p class="hint-l">${t("Choisissez un modèle puis adaptez-le. Les durées légales (essai, préavis) restent à remplir par votre service juridique : alo.ht ne les fixe pas.")}</p>
      <form class="rh-form" data-rhf="rules"><div class="two">
        <label class="field"><span>${t("Secteur")}</span><select name="sector" ${ownerAll() ? "" : "disabled"}>${Object.entries(SECTORS).map(([k, l]) => `<option value="${k}" ${sector === k ? "selected" : ""}>${t(l)}</option>`).join("")}</select></label>
        <div class="field"><span>&nbsp;</span>${ownerAll() ? `<button class="btn btn-plain" type="button" data-rh="rules-template">${t("Appliquer le modèle de ce secteur")}</button>` : ""}</div></div>
        <div class="three-f">
          <label class="field"><span>${t("Période d’essai (mois)")}</span><input name="probation_months" inputmode="numeric" value="${x(R.probation_months ?? "")}" /></label>
          <label class="field"><span>${t("Préavis (jours)")}</span><input name="notice_days" inputmode="numeric" value="${x(R.notice_days ?? "")}" /></label>
          <label class="field"><span>${t("Évaluation du personnel")}</span><select name="review_frequency">${["annuelle", "semestrielle", "trimestrielle"].map((k) => `<option value="${k}" ${R.review_frequency === k ? "selected" : ""}>${t(k[0].toUpperCase() + k.slice(1))}</option>`).join("")}</select></label></div>
        <div class="two"><label class="field"><span>${t("Évaluateurs par recrutement (au moins)")}</span><input name="evaluators_min" inputmode="numeric" value="${x(R.evaluators_min ?? "")}" /></label>
          <label class="pq-consent rh-check"><input type="checkbox" name="coi_required" ${R.coi_required ? "checked" : ""} /><span>${t("Déclaration de conflit d’intérêts obligatoire pour évaluer")}</span></label></div>
        <label class="field"><span>${t("Liste d’intégration (une étape par ligne)")}</span><textarea name="onboarding_checklist" rows="5">${x((R.onboarding_checklist || []).join("\n"))}</textarea></label>
        <label class="field"><span>${t("Liste de départ (une étape par ligne)")}</span><textarea name="exit_checklist" rows="5">${x((R.exit_checklist || []).join("\n"))}</textarea></label>
        ${ORG_RULES.updated_at ? `<p class="hint-l">${t("Modifié le")} ${fmt(ORG_RULES.updated_at)}${ORG_RULES.updated_by_email ? " · " + x(ORG_RULES.updated_by_email) : ""}</p>` : ""}
        <p class="ap-err" hidden></p>${ownerAll() ? `<button class="btn" type="submit">${t("Enregistrer les règles")}</button>` : ""}</form>
      <p class="hint-l">${t("Les nouvelles intégrations et les nouveaux départs suivent ces listes. L’approbation interne des recrutements se règle dans « Demandes de recrutement ».")}</p></section>` : ""}`;
}
function unitForm(u) {
  return `<form class="rh-form" data-rhf="unit" ${u.id ? `data-id="${u.id}"` : ""}><div class="three-f">
    <label class="field"><span>${t("Nom")}</span><input name="name" required minlength="2" maxlength="160" value="${x(u.name || "")}" /></label>
    <label class="field"><span>${t("Type")}</span><select name="kind">${Object.entries(UNIT_KIND).map(([k, l]) => `<option value="${k}" ${u.kind === k ? "selected" : ""}>${t(l)}</option>`).join("")}</select></label>
    <label class="field"><span>${t("Rattachée à")}</span><select name="parent_id"><option value="">${t("Directement à l’organisation")}</option>${UNITS.filter((z) => z.id !== u.id).map((z) => `<option value="${z.id}" ${u.parent_id === z.id ? "selected" : ""}>${x(z.name)}</option>`).join("")}</select></label></div>
    <p class="ap-err" hidden></p><div class="row"><button class="btn" type="submit">${t("Enregistrer")}</button><button class="btn btn-plain" type="button" data-rh="unit-edit" data-id="">${t("Annuler")}</button></div></form>`;
}
function pilotUpsell(f) {
  return `<section class="ap-card"><h2>${t(FEATURES[f].name)}</h2><div class="ew-upsell"><b>${t(FEATURES[f].pitch)}</b>
    <span>${t("Disponible pendant le pilote, sur accord avec l’équipe ALO. Prix par employé et par mois à confirmer.")}</span>
    <a class="link" href="mailto:contact@alo.ht?subject=Pilote%20alo.ht">${t("Demander l’accès au pilote")}</a></div></section>`;
}

// ---------- Actions after hiring that need someone ----------
function rhActions() {
  if (!has("personnel")) return [];
  return STAFF.filter((e) => e.status === "depart" && e.open_tasks > 0).map((e) => ({ key: "dep" + e.id, urgent: e.end_date && new Date(e.end_date) < today0() ? 1 : 0,
    txt: `${t("Départ")} : ${e.person_name} — ${e.open_tasks} ${t("étape(s) à terminer")}`, owner: e.manager_email || t("Responsable"), due: e.end_date, btn: "Ouvrir", href: `#employe-${e.id}-depart` }));
}

// ---------- Events (called from employeur.js) ----------
async function rhReload(id) { if (!DEMO) { await loadRH(); if (id) await loadEmployee(id); } }
async function rhClick(el, d) {
  const a = d.rh; if (!a) return false;
  const id = +d.id, e = EMPD[id];
  try {
    if (a === "staff-form") { STAFF_FORM = !STAFF_FORM; STAFF_IMPORT = false; return draw(), true; }
    if (a === "staff-import") { STAFF_IMPORT = !STAFF_IMPORT; STAFF_FORM = false; return draw(), true; }
    if (a === "unit-edit") { UNIT_EDIT = d.id || null; return draw(), true; }
    if (a === "unit-del") { if (!confirm(t("Supprimer cette unité ?"))) return true; if (!DEMO) await rpc("unit_delete", { p_id: d.id }); else UNITS = UNITS.filter((u) => u.id !== d.id); await rhReload(); FLASH = t("Unité supprimée."); return draw(), true; }
    if (a === "mob-off") { if (!DEMO) await rpc("mobility_set", { p_id: id, p_ok: false, p_agreed: false }); else e.mobility_ok = false; await rhReload(id); return draw(), true; }
    if (a === "train-done") { if (!DEMO) await rpc("training_save", { p: { employee_id: id, id: d.tid, status: "suivie" } }); else e.trainings.find((z) => z.id === +d.tid).status = "suivie"; await rhReload(id); return draw(), true; }
    if (a === "doc-open") { if (DEMO) return alert(t("Exemple : aucun fichier réel.")), true; const { data, error } = await db().storage.from("employee-docs").createSignedUrl(d.path, 120); if (error) throw error; window.open(data.signedUrl, "_blank", "noopener"); return true; }
    if (a === "certificate") { if (!DEMO) await rpc("departure_certificate", { p_id: id }); else e.departure.certificate_issued_at = e.departure.certificate_issued_at || new Date().toISOString(); printCertificate(e); await rhReload(id); return draw(), true; }
    if (a === "exit-done") { if (!DEMO) await rpc("departure_complete", { p_id: id }); else { e.departure.completed_at = new Date().toISOString(); e.status = "parti"; STAFF.find((z) => z.id === id).status = "parti"; } await rhReload(id); FLASH = t("Départ terminé ; le dossier est conservé."); return draw(), true; }
    if (a === "exit-cancel") { if (!confirm(t("Annuler ce départ ?"))) return true; if (!DEMO) await rpc("departure_cancel", { p_id: id }); else { e.departure = null; e.status = "actif"; STAFF.find((z) => z.id === id).status = "actif"; } await rhReload(id); return draw(), true; }
    if (a === "rules-template") { const sec = document.querySelector("[data-rhf=rules] [name=sector]").value; ORG_RULES = { ...ORG_RULES, sector: sec, settings: { ...(ORG_RULES.settings || {}), ...RULE_TEMPLATES[sec] } }; FLASH = t("Modèle appliqué : vérifiez puis enregistrez."); return draw(), true; }
    if (a === "pay-open") { await payPrepare(d.period); return draw(), true; }
    if (a === "pay-csv") { payCsv(d.period); return true; }
    if (a === "pay-save" || a === "pay-validate") {
      const L = PAYDRAFT.lines.map(computeLine).map(({ employee_id, name, role, kind, currency, gross, allowances, deductions, net, missing }) => ({ employee_id, name, role, kind, currency, gross, allowances, deductions, net: missing ? null : net }));
      if (DEMO) { const r = PAYRUNS.find((z) => z.period === PAYDRAFT.period) || (PAYRUNS.unshift({ id: Date.now(), period: PAYDRAFT.period }), PAYRUNS[0]); Object.assign(r, { lines: L, status: a === "pay-validate" ? "valide" : "brouillon", validated_at: a === "pay-validate" ? new Date().toISOString() : null, validated_by_email: "marie@konekte.ht" }); }
      else { const rid = await rpc("pay_run_save", { p_period: PAYDRAFT.period, p_rules: SALARY, p_lines: L }); if (a === "pay-validate") await rpc("pay_run_validate", { p_id: rid }); PAYRUNS = await rpc("pay_runs_list"); }
      if (a === "pay-validate") PAYDRAFT.status = "valide";
      FLASH = t(a === "pay-validate" ? "Mois validé. Exportez-le pour votre logiciel de paie ou votre comptable." : "Brouillon enregistré."); return draw(), true;
    }
  } catch (er) { FLASH = er.message || t("Erreur."); FLASH_ERR = true; draw(); return true; }
  return false;
}
async function rhChange(el, d) {
  if (d.staff) { STAFF_F[d.staff] = el.value; draw(); if (d.staff === "q") { const s = document.querySelector('[data-staff="q"]'); if (s) { s.focus(); s.setSelectionRange(el.value.length, el.value.length); } } return true; }
  if (d.payi != null && d.payi !== "") { PAYDRAFT.lines[+d.payi][d.k] = dec(el.value); return draw(), true; }
  if (d.rhtask != null && d.rhtask !== "") { const id = +d.id, e = EMPD[id];
    try { if (!DEMO) await rpc("departure_task", { p_id: id, p_index: +d.rhtask, p_done: el.checked }); else Object.assign(e.departure.tasks[+d.rhtask], { done_at: el.checked ? new Date().toISOString() : null, done_by: el.checked ? "marie@konekte.ht" : null }); await rhReload(id); }
    catch (er) { el.checked = !el.checked; FLASH = er.message; FLASH_ERR = true; } return draw(), true; }
  if (d.rhunit) { try { if (!DEMO) { await rpc("member_set_unit", { p_email: d.rhunit, p_unit: el.value || null }); MEMBERS = await rpc("team_members"); } else MEMBERS.find((m) => m.email === d.rhunit).unit_id = el.value || null; FLASH = t("Accès mis à jour."); } catch (er) { FLASH = er.message; FLASH_ERR = true; } return draw(), true; }
  return false;
}
// Returns a message when handled; throws to show the error next to the form.
async function rhSubmit(f, submitter) {
  const k = f.dataset.rhf; if (!k) return null;
  const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : ""), id = +f.dataset.id;
  if (k === "emp-new" || k === "emp-edit") {
    const p = { id: f.dataset.id || "", person_name: v("person_name"), role_title: v("role_title"), unit_id: v("unit_id"), contract_type: v("contract_type"), manager_email: v("manager_email"),
      start_date: v("start_date"), end_date: v("end_date"), email: v("email"), phone: v("phone"), skills: v("skills").split(",").map((z) => z.trim()).filter(Boolean) };
    if (p.person_name.length < 2) { f.elements.person_name.focus(); throw new Error(t("Indiquez le nom de la personne.")); }
    if (DEMO) { if (id) { Object.assign(EMPD[id], p, { id }); Object.assign(STAFF.find((z) => z.id === id), p, { id }); } else STAFF.push({ ...p, id: Date.now(), status: "actif", open_tasks: 0 }); }
    else { const nid = await rpc("employee_save", { p }); await rhReload(id || nid); }
    STAFF_FORM = false; return t("Fiche enregistrée.");
  }
  if (k === "emp-import") {
    const rows = lines(v("rows")).map((l) => { const c = l.split(/\s*[;\t]\s*/); return { name: c[0] || "", role: c[1] || "", unit: c[2] || "", email: c[3] || "", phone: c[4] || "", start: c[5] || "" }; }).filter((r) => r.name.length >= 2);
    if (!rows.length) throw new Error(t("Aucune ligne valide : il faut au moins un nom."));
    let n = rows.length; if (DEMO) rows.forEach((r, i) => STAFF.push({ id: Date.now() + i, person_name: r.name, role_title: r.role, status: "actif", contract_type: "cdi", unit_id: (UNITS.find((u) => norm(u.name) === norm(r.unit)) || {}).id || null })); else { n = await rpc("employees_import", { p_rows: rows }); await rhReload(); }
    STAFF_IMPORT = false; return `${n} ${t("personne(s) importée(s).")}`;
  }
  if (k === "pay-set") {
    const p = { pay_kind: v("pay_kind"), gross: String(dec(v("gross")) || ""), allowances: String(dec(v("allowances")) || 0), currency: v("currency") };
    if (DEMO) EMPD[id].pay = { ...p, gross: +p.gross || null, allowances: +p.allowances }; else { await rpc("employee_pay_set", { p_id: id, p }); await rhReload(id); }
    return t("Rémunération enregistrée.");
  }
  if (k === "mob-on") { if (!f.elements.agreed.checked) throw new Error(t("Confirmez que la personne a donné son accord.")); if (DEMO) Object.assign(EMPD[id], { mobility_ok: true, mobility_consent_at: new Date().toISOString() }); else { await rpc("mobility_set", { p_id: id, p_ok: true, p_agreed: true }); await rhReload(id); } return t("Mobilité interne enregistrée."); }
  if (k === "talent") { TALENT = DEMO ? STAFF.filter((e) => e.mobility_ok && (!v("q") || norm(`${e.role_title} ${(e.skills || []).join(" ")}`).includes(norm(v("q"))))) : await rpc("internal_talent", { p_q: v("q") }); return ""; }
  if (k === "review") {
    const scores = REVIEW_CRIT.map((c, i) => ({ criterion: c, score: +v("s" + i), comment: v("c" + i) })).filter((s) => s.score);
    if (!v("period")) { f.elements.period.focus(); throw new Error(t("Indiquez la période évaluée.")); }
    const p = { employee_id: id, period: v("period"), scores, strengths: v("strengths"), improvements: v("improvements"), objectives: v("objectives"), training_needs: v("training_needs") };
    if (DEMO) EMPD[id].reviews.unshift({ ...p, id: Date.now(), reviewer_email: "marie@konekte.ht", created_at: new Date().toISOString() }); else { await rpc("review_save", { p }); await rhReload(id); }
    return t("Évaluation enregistrée.");
  }
  if (k === "training") { const p = { employee_id: id, title: v("title"), provider: v("provider"), on_date: v("on_date") }; if (DEMO) EMPD[id].trainings.push({ ...p, id: Date.now(), status: "prevue" }); else { await rpc("training_save", { p }); await rhReload(id); } return t("Formation ajoutée."); }
  if (k === "doc") {
    const file = f.elements.file.files[0]; if (!file) throw new Error(t("Choisissez un fichier.")); if (file.size > 10 * 1024 * 1024) throw new Error(t("Le fichier dépasse 10 Mo."));
    if (DEMO) EMPD[id].documents.unshift({ label: v("label") || file.name, name: file.name, path: "demo", uploaded_at: new Date().toISOString() });
    else { const path = `${EMP.id}/${id}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-80)}`; const up = await db().storage.from("employee-docs").upload(path, file); if (up.error) throw up.error; await rpc("employee_doc_add", { p_id: id, p_label: v("label"), p_path: path, p_name: file.name }); await rhReload(id); }
    return t("Document ajouté.");
  }
  if (k === "note") { if (DEMO) EMPD[id].events.unshift({ kind: "note", summary: v("text"), actor_email: "marie@konekte.ht", at: new Date().toISOString() }); else { await rpc("employee_note", { p_id: id, p_kind: "note", p_text: v("text") }); await rhReload(id); } return t("Note ajoutée."); }
  if (k === "exit") {
    if (!v("reason")) { f.elements.reason.focus(); throw new Error(t("Indiquez le motif du départ.")); }
    const p = { reason: v("reason"), last_day: v("last_day"), note: v("note") };
    if (DEMO) { const tasks = ((ORG_RULES.settings || {}).exit_checklist || RULE_TEMPLATES.entreprise.exit_checklist).map((label) => ({ label })); Object.assign(EMPD[id], { status: "depart", departure: { ...p, tasks, started_at: new Date().toISOString() } }); Object.assign(STAFF.find((z) => z.id === id), { status: "depart", open_tasks: tasks.length, end_date: p.last_day }); }
    else { await rpc("departure_start", { p_id: id, p }); await rhReload(id); }
    return t("Départ engagé.");
  }
  if (k === "pay-prepare") { await payPrepare(v("period")); return ""; }
  if (k === "unit") { const p = { id: f.dataset.id || "", name: v("name"), kind: v("kind"), parent_id: v("parent_id") }; if (DEMO) { if (p.id) Object.assign(UNITS.find((u) => u.id === p.id), p, { parent_id: p.parent_id || null }); else UNITS.push({ ...p, id: "u" + Date.now(), parent_id: p.parent_id || null, people: 0 }); } else { await rpc("unit_save", { p }); await rhReload(); } UNIT_EDIT = null; return t("Unité enregistrée."); }
  if (k === "rules") {
    const settings = { probation_months: v("probation_months") === "" ? null : +v("probation_months"), notice_days: v("notice_days") === "" ? null : +v("notice_days"), review_frequency: v("review_frequency"),
      evaluators_min: v("evaluators_min") === "" ? null : +v("evaluators_min"), coi_required: f.elements.coi_required.checked, onboarding_checklist: lines(v("onboarding_checklist")), exit_checklist: lines(v("exit_checklist")) };
    if (DEMO) ORG_RULES = { sector: v("sector"), settings, updated_at: new Date().toISOString(), updated_by_email: "marie@konekte.ht" }; else { await rpc("rules_save", { p_sector: v("sector"), p_settings: settings }); ORG_RULES = await rpc("rules_get"); }
    return t("Règles enregistrées.");
  }
  return null;
}

// ---------- Sample data (?demo=1) ----------
function demoRH() {
  const d = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
  SCOPE = { role: ROLE, unit_id: null, unit_name: null };
  UNITS = [{ id: "u1", parent_id: null, name: "Direction financière", kind: "direction", people: 2 }, { id: "u2", parent_id: "u1", name: "Comptabilité", kind: "service", people: 1 },
    { id: "u3", parent_id: null, name: "Projet Dlo Pwòp", kind: "projet", people: 1 }, { id: "u4", parent_id: null, name: "Opérations", kind: "departement", people: 1 }];
  STAFF = [
    { id: 901, unit_id: "u1", person_name: "Nadège Louis", role_title: "Responsable financier", contract_type: "cdi", start_date: d(5), status: "actif", skills: ["Reporting financier", "Excel"], mobility_ok: false, manager_email: "marie@konekte.ht", open_tasks: 0, last_review: null },
    { id: 902, unit_id: "u2", person_name: "Kervens Paul", role_title: "Comptable", contract_type: "cdi", start_date: d(400), status: "actif", skills: ["QuickBooks", "Fiscalité", "Excel"], mobility_ok: true, manager_email: "marie@konekte.ht", open_tasks: 0, last_review: "Année 2025" },
    { id: 903, unit_id: "u3", person_name: "Rose-Marie Jean", role_title: "Chargée de suivi et évaluation", contract_type: "consultant", start_date: d(120), end_date: d(-60), status: "actif", skills: ["Suivi-évaluation", "Enquêtes"], mobility_ok: true, manager_email: "rh@konekte.ht", open_tasks: 0 },
    { id: 904, unit_id: "u4", person_name: "Jacques Pierre", role_title: "Assistant logistique", contract_type: "cdd", start_date: d(700), end_date: d(-3), status: "depart", skills: ["Logistique"], mobility_ok: false, manager_email: "rh@konekte.ht", open_tasks: 3 },
  ];
  ORG_RULES = { sector: "entreprise", settings: { ...RULE_TEMPLATES.entreprise } };
  PAYRUNS = [{ id: 1, period: (() => { const n = new Date(); n.setMonth(n.getMonth() - 1); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`; })(), status: "valide", validated_at: d(10), validated_by_email: "marie@konekte.ht",
    lines: [{ employee_id: 902, name: "Kervens Paul", role: "Comptable", kind: "salaire", currency: "HTG", gross: 45000, allowances: 0 }, { employee_id: 903, name: "Rose-Marie Jean", role: "Chargée de suivi et évaluation", kind: "honoraires", currency: "USD", gross: 1200, allowances: 0 }] }];
}
function demoEmployee(id) {
  const s = STAFF.find((e) => e.id === id) || STAFF[0];
  const base = { ...s, company: EMP.company, unit_name: unitName(s.unit_id), email: "", phone: "", application_id: s.id === 901 ? 103 : null,
    events: [{ kind: "arrivee", summary: s.id === 901 ? "Arrivée enregistrée depuis l’embauche confirmée" : "Personne ajoutée au personnel", actor_email: "marie@konekte.ht", at: new Date(Date.now() - 5 * DAY).toISOString() }],
    reviews: s.id === 902 ? [{ id: 1, period: "Année 2025", reviewer_email: "marie@konekte.ht", created_at: new Date(Date.now() - 300 * DAY).toISOString(), scores: REVIEW_CRIT.map((c, i) => ({ criterion: c, score: [4, 5, 4, 3][i] })), strengths: "Rigueur, clôtures mensuelles à l’heure.", objectives: "Prendre en charge la déclaration fiscale annuelle.", training_needs: "Fiscalité des entreprises" }] : [],
    trainings: s.id === 902 ? [{ id: 1, title: "Fiscalité des entreprises", provider: "CFI", on_date: new Date(Date.now() + 40 * DAY).toISOString().slice(0, 10), status: "prevue" }] : [], documents: [], departure: null };
  if (ROLE === "proprietaire") base.pay = s.id === 902 ? { pay_kind: "salaire", gross: 45000, allowances: 0, currency: "HTG" } : s.id === 903 ? { pay_kind: "honoraires", gross: 1200, allowances: 0, currency: "USD" } : null;
  if (s.id === 904) base.departure = { reason: "fin_contrat", last_day: s.end_date, note: "", started_at: new Date(Date.now() - 6 * DAY).toISOString(),
    tasks: [{ label: "Restitution du matériel et des badges", done_at: new Date(Date.now() - 2 * DAY).toISOString(), done_by: "rh@konekte.ht" }, { label: "Fermeture des accès", done_at: null }, { label: "Passation des dossiers", done_at: new Date(Date.now() - DAY).toISOString(), done_by: "rh@konekte.ht" }, { label: "Solde de tout compte avec la paie", done_at: null }, { label: "Certificat de travail remis", done_at: null }] };
  return base;
}
function demoPayInputs() {
  return STAFF.filter((e) => e.status !== "parti").map((e) => ({ employee_id: e.id, person_name: e.person_name, role_title: e.role_title, pay_kind: e.contract_type === "consultant" ? "honoraires" : "salaire",
    currency: e.id === 903 ? "USD" : "HTG", gross: { 901: 120000, 902: 45000, 903: 1200, 904: 25000 }[e.id] ?? null, allowances: e.id === 901 ? 10000 : 0 }));
}
