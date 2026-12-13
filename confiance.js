// alo.ht — trust briques: verification of profile items, and sharing with partners only with the worker's consent.
// Nothing is shown as « Vérifiée » without a record in verification_requests (who checked it, how, when).

const VERIF_LIVE = !!(window.ALO_CONFIG && window.ALO_CONFIG.VERIFICATION);   // requests open once the ALO team is ready to process them
const VKIND = { identite: "Identité", diplome: "Diplôme", experience: "Expérience", certification: "Certification" };
const VMETHOD = { document: "Document original examiné", etablissement: "Confirmé auprès de l’établissement", employeur: "Confirmé auprès de l’employeur",
  en_personne: "Vérifié en personne", video: "Vérifié par vidéo" };
const VSTATUS = { soumise: "Envoyée", en_cours: "En cours de vérification", info_demandee: "Information demandée", verifiee: "Vérifiée", refusee: "Non vérifiée", annulee: "Annulée" };
const VTONE = { soumise: "s-int", en_cours: "s-int", info_demandee: "s-warn", verifiee: "s-ok", refusee: "s-no", annulee: "s-sent" };
const SCOPES = { profil: ["Votre Profil ALO", "Nom, titre, ville, résumé, expériences, formations, compétences, langues, certifications et projets."],
  verifications: ["Vos éléments vérifiés", "Ce qu’ALO a vérifié, comment et à quelle date."],
  contact: ["Vos coordonnées", "Votre e-mail et votre téléphone."] };

// The items of a Profil ALO that can be verified, with a stable key (same idea as the profile's own duplicate check).
const verifKey = (kind, s) => kind + ":" + norm(s).replace(/\s+/g, " ").trim().slice(0, 200);
// « Vérifiée » next to a profile item, only when ALO recorded the check.
function verifMark(index, kind, s) { const v = index && index[verifKey(kind, s)]; return v && v.status === "verifiee" ? ` <span class="vmark" title="${esc(verifLine(v))}">${t("Vérifiée")}</span>` : ""; }
function verifiableItems(P) {
  P = P || {};
  const k = verifKey;
  const out = [{ kind: "identite", key: "identite", label: P.name || t("Votre identité") }];
  (P.education || []).filter((e) => e.degree || e.school).forEach((e) => out.push({ kind: "diplome", key: k("diplome", `${e.degree}|${e.school}`), label: [e.degree, e.school, e.year].filter(Boolean).join(" — "), who: e.school }));
  (P.experiences || []).filter((e) => e.role || e.company).forEach((e) => out.push({ kind: "experience", key: k("experience", `${e.role}|${e.company}`), label: [e.role, e.company, [e.start, e.end].filter(Boolean).join(" – ")].filter(Boolean).join(" — "), who: e.company }));
  (P.certifications || []).filter((e) => e.name).forEach((e) => out.push({ kind: "certification", key: k("certification", `${e.name}|${e.issuer}`), label: [e.name, e.issuer, e.year].filter(Boolean).join(" — "), who: e.issuer }));
  return out;
}
// Latest request per item key.
function verifIndex(list) { const m = {}; (list || []).forEach((v) => { if (!m[v.item_key] || new Date(v.created_at) > new Date(m[v.item_key].created_at)) m[v.item_key] = v; }); return m; }
// « Vérifiée · Confirmé auprès de l’établissement · 12 décembre 2026 » — only for a real verified record.
function verifLine(v) { return v && v.status === "verifiee" ? `${t("Vérifiée")} · ${t(VMETHOD[v.method] || "")} · ${fmtDay(v.verified_at)}` : ""; }

async function loadMyVerifications() {
  if (DEMO) return DEMO_VERIFS;
  try { const { data, error } = await db().rpc("my_verifications"); if (error) throw error; return data || []; }
  catch (e) { if (e && ["PGRST202", "42883"].includes(e.code)) return []; throw e; }
}
async function loadMyConsents() {
  if (DEMO) return DEMO_CONSENTS;
  try { const { data, error } = await db().rpc("my_consents"); if (error) throw error; return data || []; }
  catch (e) { if (e && ["PGRST202", "42883"].includes(e.code)) return []; throw e; }
}
async function uploadVerifDocs(files, uid) {
  const out = [];
  for (const file of files) {
    if (file.size > 10 * 1024 * 1024) throw new Error(t("Le fichier dépasse 10 Mo."));
    if (DEMO) { out.push({ path: `demo/${file.name}`, name: file.name }); continue; }
    const path = `${uid}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-80)}`;
    const { error } = await db().storage.from("verification-docs").upload(path, file, { upsert: false });
    if (error) throw error;
    out.push({ path, name: file.name });
  }
  return out;
}

// Sample data (?demo=1): nothing is saved.
const DEMO_VERIFS = [
  { id: 1, kind: "diplome", item_key: "diplome:licence en comptabilite|universite d’etat d’haiti", label: "Licence en comptabilité — Université d’État d’Haïti — 2022", status: "verifiee", method: "etablissement", verified_at: "2026-12-02T14:00:00Z", created_at: "2026-11-28T10:00:00Z", documents: 1 },
  { id: 2, kind: "experience", item_key: "experience:assistante comptable|cabinet fanmi & associes", label: "Assistante comptable — Cabinet Fanmi & Associés — 2022 – Aujourd’hui", status: "info_demandee", info_request: "Ajoutez une attestation de travail ou le contact de votre responsable.", created_at: "2026-12-05T10:00:00Z", documents: 0 },
];
const DEMO_CONSENTS = [
  { id: "c1", partner: "Plateforme partenaire (exemple)", website: "https://exemple.com", scopes: ["profil", "verifications"], granted_at: "2026-12-01T09:00:00Z", expires_at: "2027-12-01T09:00:00Z", revoked_at: null, last_used_at: "2026-12-10T16:20:00Z", uses: 3 },
];
