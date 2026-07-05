"use strict";
/* GPAT Mission Control — standalone PWA build
   No bundler deps beyond React + ReactDOM (loaded via CDN in index.html).
   Persists with localStorage. AI features use a user-supplied Anthropic API key. */
const { useState, useEffect, useRef, useMemo } = React;
/* ---------------- Icon system (emoji-based, no icon library needed) ---------------- */
const ICONS = {
    Dashboard: "📊", Roadmap: "📅", Subjects: "📖", Practice: "🧠", Mock: "📝",
    Revision: "🔁", Mistakes: "⚠️", Flashcards: "🗂️", Tutor: "💬", Analytics: "📈",
    Settings: "⚙️", Moon: "🌙", Sun: "☀️", Search: "🔍", Bookmark: "🔖",
    ChevronRight: "›", ChevronLeft: "‹", Check: "✅", XCircle: "❌", Clock: "⏱️",
    Flame: "🔥", Target: "🎯", Award: "🏅", Sparkles: "✨", Send: "➤",
    Loader: "⏳", Plus: "➕", Zap: "⚡", Trophy: "🏆", X: "✕", Menu: "☰", Refresh: "🔄",
};
function Ic({ name, size = 16, className = "", spin = false }) {
    return React.createElement("span", { className: `${className} ${spin ? "spin" : ""}`, style: { fontSize: size, lineHeight: 1, display: "inline-block" } }, ICONS[name] || "");
}
/* ---------------- Storage (localStorage, synchronous but wrapped async) ---------------- */
async function storeGet(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null)
            return fallback;
        return JSON.parse(raw);
    }
    catch (e) {
        return fallback;
    }
}
async function storeSet(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    }
    catch (e) { /* storage full or blocked */ }
}
/* ---------------- AI helper (uses a user-supplied Anthropic API key) ---------------- */
function getApiKey() { return localStorage.getItem("gpat_api_key") || ""; }
async function callClaude(userPrompt, { system, maxTokens = 1500 } = {}) {
    const apiKey = getApiKey();
    if (!apiKey) {
        const err = new Error("NO_KEY");
        err.code = "NO_KEY";
        throw err;
    }
    const body = { model: "claude-sonnet-4-6", max_tokens: maxTokens, messages: [{ role: "user", content: userPrompt }] };
    if (system)
        body.system = system;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
            "content-type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const t = await res.text().catch(() => "");
        throw new Error("API_ERROR: " + res.status + " " + t.slice(0, 200));
    }
    const data = await res.json();
    return ((data === null || data === void 0 ? void 0 : data.content) || []).map((b) => (b.type === "text" ? b.text : "")).filter(Boolean).join("\n");
}
function extractJson(text) {
    let t = (text || "").trim();
    t = t.replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
    const firstCurly = t.indexOf("{"), firstBrack = t.indexOf("[");
    const first = firstCurly === -1 ? firstBrack : (firstBrack === -1 ? firstCurly : Math.min(firstCurly, firstBrack));
    const last = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
    if (first !== -1 && last !== -1)
        t = t.slice(first, last + 1);
    try {
        return JSON.parse(t);
    }
    catch (e) {
        return null;
    }
}
/* ---------------- Syllabus data ---------------- */
const SUBJECTS = [
    { id: "pharmacology", name: "Pharmacology", weight: 18, color: "#7C6BE0" },
    { id: "pharmaceutics", name: "Pharmaceutics", weight: 14, color: "#3E92CC" },
    { id: "medchem", name: "Medicinal Chemistry", weight: 11, color: "#E0A458" },
    { id: "pharmacognosy", name: "Pharmacognosy", weight: 9, color: "#5FA777" },
    { id: "pharmanalysis", name: "Pharmaceutical Analysis", weight: 8, color: "#D9724B" },
    { id: "orgchem", name: "Organic Chemistry", weight: 7, color: "#B85C9E" },
    { id: "biochem", name: "Biochemistry", weight: 6, color: "#4C9F8F" },
    { id: "microbio", name: "Microbiology", weight: 5, color: "#8E7CC3" },
    { id: "inorgchem", name: "Inorganic Chemistry", weight: 4, color: "#C97B63" },
    { id: "biotech", name: "Biotechnology", weight: 4, color: "#6FA8A0" },
    { id: "pathophys", name: "Pathophysiology", weight: 4, color: "#B0674E" },
    { id: "anatomy", name: "Human Anatomy & Physiology", weight: 4, color: "#7A9E7E" },
    { id: "jurisprudence", name: "Jurisprudence", weight: 4, color: "#8C8C6E" },
    { id: "hospitalpharm", name: "Hospital Pharmacy", weight: 3, color: "#9E7A9E" },
    { id: "clinicalpharm", name: "Clinical Pharmacy", weight: 3, color: "#6E8C9E" },
    { id: "cpd", name: "Current Pharmaceutical Developments", weight: 3, color: "#A0906F" },
];
const TOPICS = {
    pharmacology: ["Receptor Pharmacology & GPCRs", "Autonomic Nervous System", "CNS Drugs", "Cardiovascular Pharmacology", "Chemotherapy of Malaria", "Anticancer Drugs", "Endocrine Pharmacology", "Autacoids & NSAIDs"],
    pharmaceutics: ["Physical Pharmacy", "Dosage Forms", "Novel Drug Delivery Systems", "Biopharmaceutics & Pharmacokinetics", "Pharmaceutical Engineering", "Cosmetics & Sterilization"],
    medchem: ["Drug Design & SAR", "Cardiovascular Drugs", "CNS Agents", "Antibiotics & Antimicrobials", "Anticancer Agents (Imatinib, Monoclonal Antibodies)", "PDE Inhibitors"],
    pharmacognosy: ["Carbohydrates & Glycosides (Cardiac Glycosides, Anthraquinones)", "Alkaloids", "Volatile Oils", "Tannins & Resins", "Biotechnology of Crude Drugs", "Marketed Herbal Products"],
    pharmanalysis: ["UV-Visible Spectroscopy", "IR & NMR", "Chromatography (HPLC, GC)", "Titrimetric Analysis", "Mass Spectrometry", "Validation & QC"],
    orgchem: ["Stereochemistry", "Named Reactions", "Aromatic Chemistry", "Heterocyclic Compounds"],
    biochem: ["Enzymes & Kinetics", "Carbohydrate Metabolism", "Lipid Metabolism", "Molecular Biology Basics"],
    microbio: ["Sterilization Methods", "Microbial Identification", "Immunology Basics", "Vaccines & Sera"],
    inorgchem: ["Gastrointestinal Agents", "Essential & Trace Elements", "Radiopharmaceuticals"],
    biotech: ["Recombinant DNA Technology", "Monoclonal Antibody Production", "Fermentation Technology"],
    pathophys: ["Cardiovascular Pathophysiology", "Renal & Hepatic Disorders", "Diabetes & Endocrine Disorders"],
    anatomy: ["Cardiovascular System", "Nervous System", "Renal Physiology", "Endocrine System"],
    jurisprudence: ["Drugs & Cosmetics Act Schedules", "Pharmacy Act", "Narcotic Drugs & Psychotropic Substances Act", "Medical Devices Rules"],
    hospitalpharm: ["Hospital Formulary", "Drug Distribution Systems", "Adverse Drug Reaction Monitoring"],
    clinicalpharm: ["Therapeutic Drug Monitoring", "Patient Counselling", "Drug Interactions"],
    cpd: ["Biosimilars", "Pharmacovigilance Updates", "Regulatory Updates (CDSCO/USFDA)", "Artificial Intelligence in Pharma"],
};
const SRS_INTERVALS = [1, 3, 7, 15, 30, 60, 90];
const FLAGSHIP_CONTENT = {
    "pharmacognosy-Carbohydrates & Glycosides (Cardiac Glycosides, Anthraquinones)": {
        theory: "Cardiac glycosides (digoxin, digitoxin from Digitalis; ouabain from Strophanthus) share a steroid nucleus fused to a five-membered butenolide (cardenolide) or six-membered ring (bufadienolide) lactone at C-17, with sugars attached at C-3. The aglycone ring fusion is cis-anti-cis, specifically 5β,14β-configuration, essential for Na+/K+-ATPase inhibition. Anthraquinone glycosides (senna, aloe, rhubarb, cascara) are purgatives acting on the large intestine after hydrolysis by colonic bacteria.",
        concepts: ["Cardiac glycoside aglycone ring fusion: 5β,14β (cis-anti-cis) — the classic repeated GPAT fact.", "Digoxin has narrow therapeutic index; used in CHF and atrial fibrillation.", "Barbaloin (aloin) is the chief anthraquinone glycoside of Aloe vera; content ~3-3.5% in commercial Aloe vera.", "Sennosides A & B are dianthrone glycosides — a distinct subclass from monomeric anthraquinones."],
        mnemonic: "\"5β-14β Makes the Heart Agree\" — cis-anti-cis fusion is what makes cardenolides bind Na+/K+ ATPase.",
        table: [["Drug", "Source", "Type", "Use"], ["Digoxin", "Digitalis lanata", "Cardenolide", "CHF, AF"], ["Ouabain", "Strophanthus gratus", "Cardenolide", "IV inotrope"], ["Barbaloin", "Aloe vera", "Anthraquinone", "Purgative"], ["Sennoside A/B", "Senna", "Dianthrone", "Purgative"]],
        clinical: "Digoxin toxicity presents with GI upset, visual disturbances (xanthopsia), and arrhythmias; hypokalemia potentiates toxicity because K+ competes with digoxin at the same ATPase site.",
        highYield: ["5β,14β configuration is the single most repeated pharmacognosy fact on GPAT.", "C-glycosidic bond in barbaloin resists acid hydrolysis, unlike O-glycosides."],
        examTricks: ["If a question gives 'aglycone configuration' + 'digitalis', answer is almost always 5β,14β.", "Distinguish C-glycoside (barbaloin) from O-glycoside (most others)."],
        faqs: [{ q: "Why is hypokalemia dangerous with digoxin?", a: "K+ and digoxin compete for the same site on Na+/K+-ATPase; low K+ increases digoxin binding and toxicity risk." }],
        pyqTrend: "Asked in several GPAT papers in some form — either aglycone stereochemistry or drug source/content questions.",
        expectedQuestions: ["Ring-fusion stereodescriptor identification question.", "% barbaloin content in Aloe species.", "Match glycoside class to plant source."],
        revisionSummary: "Cardiac glycosides = steroid + lactone + sugar, 5β,14β fusion, Na+/K+-ATPase inhibitors. Anthraquinones = purgatives; C- vs O-glycoside distinction matters.",
    },
    "medchem-Anticancer Agents (Imatinib, Monoclonal Antibodies)": {
        theory: "Imatinib is a tyrosine kinase inhibitor selectively inhibiting BCR-ABL, the fusion protein from the Philadelphia chromosome translocation t(9;22) in CML. Monoclonal antibodies are named by suffix: rituximab (anti-CD20) for CD20+ non-Hodgkin lymphoma; trastuzumab (anti-HER2) for breast cancer; bevacizumab (anti-VEGF), antiangiogenic.",
        concepts: ["Imatinib = first targeted small-molecule kinase inhibitor (2001), revolutionized CML therapy.", "mAb suffix: -ximab=chimeric, -zumab=humanized, -umab=fully human, -momab=murine.", "Rituximab targets CD20 on B-lymphocytes.", "Dasatinib/nilotinib used in imatinib-resistant CML."],
        mnemonic: "\"RituxiMAB hits B-cells' CD20 tag\"",
        table: [["Drug", "Target", "Class", "Use"], ["Imatinib", "BCR-ABL", "Small molecule TKI", "Ph+ CML"], ["Rituximab", "CD20", "Chimeric mAb", "NHL"], ["Trastuzumab", "HER2", "Humanized mAb", "Breast ca"], ["Bevacizumab", "VEGF", "Humanized mAb", "Antiangiogenic"]],
        clinical: "Trastuzumab requires confirmed HER2 overexpression testing before use and cardiac monitoring due to cardiotoxicity risk.",
        highYield: ["Imatinib mechanism + Ph chromosome link is a GPAT favourite.", "mAb suffix rules are an easy scoring pattern once memorized."],
        examTricks: ["CML→imatinib, CD20+ NHL→rituximab pairings are near-fixed answers.", "Imatinib is NOT an antibody — it's a small molecule."],
        faqs: [{ q: "Is imatinib a monoclonal antibody?", a: "No — it's a small-molecule tyrosine kinase inhibitor, not a biologic." }],
        pyqTrend: "mAb-target matching and CML drug-of-choice questions recur across GPAT papers.",
        expectedQuestions: ["Match mAb to molecular target.", "Drug of choice for Ph+ CML.", "Suffix nomenclature question."],
        revisionSummary: "Imatinib blocks BCR-ABL in Ph+ CML. Know target-drug-indication triplets for 4-5 commonly tested mAbs.",
    },
    "jurisprudence-Drugs & Cosmetics Act Schedules": {
        theory: "Schedule H lists prescription-only drugs; Schedule H1 (added 2013) covers habit-forming/antibiotic drugs with mandatory record-keeping; Schedule G lists caution-labelled drugs for use under medical supervision; Schedule P specifies shelf-life; Schedule F2/F3 specify standards for surgical dressings/umbilical tapes; Schedule Y governs clinical trial requirements; Schedule V covers patent/proprietary medicine standards.",
        concepts: ["Schedule H = prescription drugs; H1 = tighter control with mandatory register.", "Schedule G = caution-labelled, medical supervision.", "Schedule P = shelf life.", "Schedule Y = clinical trials.", "F2 = surgical dressings; F3 = umbilical tapes."],
        mnemonic: "\"H for prescription, G for caution-label, P for expiry Period, Y for trials\"",
        table: [["Schedule", "Governs"], ["H/H1", "Prescription / habit-forming drugs"], ["G", "Caution-labelled drugs"], ["P", "Shelf life"], ["Y", "Clinical trials"], ["F2/F3", "Surgical dressings / umbilical tapes"], ["V", "Patent & proprietary medicines"]],
        clinical: "Pharmacists must maintain a separate register for Schedule H1 sales (patient, doctor, drug, quantity) — a frequently tested practical point.",
        highYield: ["Schedule-to-description matching is one of the most reliable recurring GPAT question types.", "Misbranded vs adulterated vs spurious drug definitions are commonly confused."],
        examTricks: ["Anchor on the schedule you're most sure of first, then eliminate.", "Fictitious manufacturer name = Spurious drug, not misbranded."],
        faqs: [{ q: "Difference between misbranded and spurious?", a: "Misbranded = false/misleading labelling by a genuine manufacturer; spurious = fictitious manufacturer or imitation of another drug." }],
        pyqTrend: "Schedule matching questions confirmed in recent GPAT papers and recur nearly every year.",
        expectedQuestions: ["Match schedule letters to descriptions.", "Classify a scenario as misbranded/adulterated/spurious/NSQ."],
        revisionSummary: "Memorize each Schedule by its single defining phrase; practice the matching-question format since that's the dominant pattern.",
    },
    "pharmacology-Receptor Pharmacology & GPCRs": {
        theory: "GPCRs are seven-transmembrane receptors signalling via Gs/Gi/Gq to modulate adenylyl cyclase or phospholipase C. Most autonomic receptors (adrenergic, muscarinic, dopaminergic) are GPCRs. Insulin, by contrast, signals through a receptor tyrosine kinase, not a GPCR — a classic exception.",
        concepts: ["Gs → ↑cAMP (β-adrenergic).", "Gi → ↓cAMP (α2, M2, D2, opioid).", "Gq → PLC → IP3/DAG (α1, M1/M3, H1).", "Insulin/growth factor receptors use intrinsic tyrosine kinase — NOT GPCR.", "TSH receptor IS a GPCR (Gs-coupled) — commonly confused."],
        mnemonic: "\"Insulin Injects itself; everyone else calls G for help.\"",
        table: [["Receptor", "G-protein", "2nd Messenger"], ["β1/β2", "Gs", "↑cAMP"], ["α2, M2, D2, opioid", "Gi", "↓cAMP"], ["α1, M1/M3, H1", "Gq", "IP3/DAG"], ["Insulin, growth factors", "None (RTK)", "Tyrosine kinase"]],
        clinical: "Non-selective β-blockers affect both cardiac β1 and bronchial β2, risking bronchospasm in asthmatics — a direct consequence of receptor coupling knowledge.",
        highYield: ["'Which does NOT act through GPCR' — insulin is the classic correct answer.", "TSH being a GPCR is a common distractor trap."],
        examTricks: ["Odd-one-out with insulin among catecholamine/peptide hormones → insulin is the RTK."],
        faqs: [{ q: "Is dopamine receptor a GPCR?", a: "Yes, all five dopamine receptor subtypes (D1-D5) are GPCRs." }],
        pyqTrend: "This 'which does NOT act through GPCR' question type has recurred in similar form across papers.",
        expectedQuestions: ["Odd-one-out GPCR question mixing insulin with hormone receptors.", "Match receptor subtype to G-protein/second messenger."],
        revisionSummary: "Know Gs/Gi/Gq coupling for major autonomic receptors; insulin/growth factor receptors are RTKs — the most repeated exception fact.",
    },
};
const SEED_QUESTIONS = [
    { id: "seed-1", subject: "pharmacognosy", topic: "Carbohydrates & Glycosides (Cardiac Glycosides, Anthraquinones)", year: 2010, difficulty: "medium", q: "Cardiac glycosides have which configuration in the aglycone part of the steroid nucleus?", options: ["5α,14α-", "5α,14β-", "5β,14α-", "5β,14β-"], correct: 3, explanation: "The cis-anti-cis ring fusion in cardenolides is 5β,14β — essential for Na+/K+-ATPase inhibition.", whyOthersWrong: "Other stereodescriptor combinations don't represent the natural cardenolide ring fusion.", shortcut: "Memorize '5β,14β' — asked almost verbatim across years.", mnemonic: "5β-14β Makes the Heart Agree.", pyqRef: "GPAT 2010" },
    { id: "seed-2", subject: "pharmacognosy", topic: "Carbohydrates & Glycosides (Cardiac Glycosides, Anthraquinones)", year: 2010, difficulty: "easy", q: "The amount of barbaloin present in Aloe vera is approximately:", options: ["<1%", "3.5%", "1–1.5%", "22.5%"], correct: 1, explanation: "Commercial Aloe vera typically contains around 3-3.5% barbaloin.", whyOthersWrong: "22.5% is far too high; <1% and 1-1.5% underestimate typical content.", shortcut: "Aloe vera ≈ 3.5% barbaloin.", mnemonic: "Aloe VERA, three-point-five-percent-a.", pyqRef: "GPAT 2010" },
    { id: "seed-3", subject: "pharmacology", topic: "Chemotherapy of Malaria", year: 2010, difficulty: "medium", q: "Identify the drug NOT used in the treatment of malaria caused by Plasmodium falciparum:", options: ["Artemisinin", "Primaquine", "Quinine", "Mefloquine"], correct: 1, explanation: "Primaquine eradicates hepatic hypnozoites (P. vivax/ovale) for radical cure, not acute falciparum treatment.", whyOthersWrong: "Artemisinin, quinine, and mefloquine are blood schizonticides effective against P. falciparum.", shortcut: "Primaquine = relapse prevention, never first-line for falciparum.", mnemonic: "'Prima'quine = PRIMArily for relapse prevention.", pyqRef: "GPAT 2010" },
    { id: "seed-4", subject: "pharmacology", topic: "Receptor Pharmacology & GPCRs", year: 2010, difficulty: "medium", q: "Which one of the following drugs does NOT act through G-protein coupled receptors?", options: ["Epinephrine", "Insulin", "Dopamine", "TSH"], correct: 1, explanation: "Insulin acts via a receptor tyrosine kinase, not a GPCR.", whyOthersWrong: "Epinephrine, dopamine, and TSH all act on GPCRs.", shortcut: "Insulin/growth factors = tyrosine kinase receptors.", mnemonic: "Insulin Injects itself; everyone else calls G for help.", pyqRef: "GPAT 2010" },
    { id: "seed-5", subject: "medchem", topic: "Anticancer Agents (Imatinib, Monoclonal Antibodies)", year: 2010, difficulty: "medium", q: "Which drug is prescribed for Philadelphia-chromosome-positive chronic myeloid leukemia (CML)?", options: ["Pentostatin", "Methotrexate", "Imatinib", "L-Asparaginase"], correct: 2, explanation: "Imatinib selectively inhibits the BCR-ABL tyrosine kinase from the Philadelphia chromosome translocation.", whyOthersWrong: "Pentostatin, methotrexate, and L-asparaginase don't target BCR-ABL.", shortcut: "Ph+ CML → imatinib is a fixed pairing.", mnemonic: "IMAtinib = I'M Attacking BCR-ABL.", pyqRef: "GPAT 2010" },
    { id: "seed-6", subject: "medchem", topic: "Anticancer Agents (Imatinib, Monoclonal Antibodies)", year: 2010, difficulty: "medium", q: "Which monoclonal antibody is prescribed for patients with non-Hodgkin's lymphoma?", options: ["Infliximab", "Abciximab", "Gemtuzumab", "Rituximab"], correct: 3, explanation: "Rituximab targets CD20 on B-lymphocytes, a mainstay for CD20+ non-Hodgkin lymphoma.", whyOthersWrong: "Infliximab, abciximab, and gemtuzumab target different pathways.", shortcut: "Memorize rituximab = CD20 = NHL specifically.", mnemonic: "RituxiMAB hits B-cells' CD20 tag.", pyqRef: "GPAT 2010" },
    { id: "seed-7", subject: "pharmacology", topic: "Cardiovascular Pharmacology", year: 2010, difficulty: "hard", q: "Sildenafil is used in the treatment of which of the following disorders?", options: ["Systolic hypertension", "Unstable angina", "Pulmonary hypertension", "Hypertension due to eclampsia"], correct: 2, explanation: "Sildenafil, a PDE5 inhibitor, is approved for pulmonary arterial hypertension via increased cGMP-driven pulmonary vasodilation.", whyOthersWrong: "Contraindicated with nitrates in unstable angina; not indicated for systemic or eclamptic hypertension.", shortcut: "PDE5 inhibitors: two indications — ED and pulmonary arterial hypertension.", mnemonic: "SildenaFIL FILls pulmonary vessels with cGMP.", pyqRef: "GPAT 2010" },
    { id: "seed-8", subject: "pharmacognosy", topic: "Volatile Oils", year: 2010, difficulty: "easy", q: "Eugenol, the major aromatic constituent, is present predominantly in:", options: ["Fennel", "Tulsi (Holy Basil)", "Cardamom", "Coriander"], correct: 1, explanation: "Eugenol is a major constituent of clove oil and also significant in Tulsi oil.", whyOthersWrong: "Fennel is anethole-rich, cardamom cineole-rich, coriander linalool-rich.", shortcut: "Eugenol = clove-family scent; Tulsi is the eugenol-rich option here.", mnemonic: "EugeNOL = cloves and basiL.", pyqRef: "GPAT 2010" },
    { id: "seed-9", subject: "biochem", topic: "Enzymes & Kinetics", year: 2012, difficulty: "medium", q: "Which respective Phase-I and Phase-II reactions are the most common drug biotransformation reactions?", options: ["Oxidation and Glucuronidation", "Reduction and Acetylation", "Hydrolysis and Glucuronidation", "Oxidation and Glutathione conjugation"], correct: 0, explanation: "Oxidation (CYP450-mediated) is the most common Phase I reaction; glucuronidation the most common Phase II reaction.", whyOthersWrong: "Reduction, hydrolysis, and glutathione conjugation occur but less frequently overall.", shortcut: "Phase I→oxidation, Phase II→glucuronidation, pair them.", mnemonic: "OxidationOpens, GlucuronidationGlues.", pyqRef: "GPAT 2012" },
    { id: "seed-10", subject: "jurisprudence", topic: "Drugs & Cosmetics Act Schedules", year: 2025, difficulty: "hard", q: "Match Schedule H, G, P, F2 with: (I) Life period of drugs (II) Drugs under RMP supervision (III) List of prescription drugs (IV) Standards for surgical dressing.", options: ["H-III,G-II,P-I,F2-IV", "H-I,G-III,P-IV,F2-II", "H-II,G-I,P-III,F2-IV", "H-IV,G-II,P-I,F2-III"], correct: 0, explanation: "H=prescription drugs(III); G=caution-label under RMP(II); P=life period(I); F2=surgical dressing standards(IV).", whyOthersWrong: "Other combinations mis-assign at least one schedule.", shortcut: "Anchor on Schedule H first, then eliminate.", mnemonic: "H-prescription, G-caution/RMP, P-shelf life, F2-dressings.", pyqRef: "GPAT 2025 (memory-based)" },
    { id: "seed-11", subject: "jurisprudence", topic: "Drugs & Cosmetics Act Schedules", year: 2025, difficulty: "medium", q: "If the label bears the name of an individual/company purporting to be the manufacturer, but that individual/company is fictitious, the drug is classified as:", options: ["Misbranded Drug", "Adulterated Drug", "Spurious Drug", "Not of Standard Quality"], correct: 2, explanation: "A drug bearing a fictitious manufacturer name is legally a Spurious drug.", whyOthersWrong: "Misbranded, adulterated, and NSQ definitions don't specifically cover a fictitious manufacturer identity.", shortcut: "Fictitious/fake manufacturer → always 'Spurious'.", mnemonic: "Spurious = Sham identity.", pyqRef: "GPAT 2025 (memory-based)" },
    { id: "seed-12", subject: "pharmacognosy", topic: "Volatile Oils", year: 2010, difficulty: "medium", q: "Quassia wood is commonly adulterated with:", options: ["Brucea antidysenterica", "Cassia angustifolia", "Cinnamomum zeylanicum", "Cephaelis ipecacuanha"], correct: 0, explanation: "Quassia wood is commonly adulterated with the bitter wood of Brucea antidysenterica.", whyOthersWrong: "Cassia, cinnamon, and ipecac are unrelated adulterants for quassia wood.", shortcut: "Pair each crude drug with its named adulterant.", mnemonic: "Quassia's fake friend is Brucea.", pyqRef: "GPAT 2010" },
];
/* ---------------- Utilities ---------------- */
function todayISO() { return new Date().toISOString().slice(0, 10); }
function addDays(dateStr, days) { const d = new Date(dateStr); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
function fmtDate(d) { return new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }
function buildRoadmap(startDate, examDate) {
    const totalDays = Math.max(daysBetween(startDate, examDate), 30);
    const phaseDefs = [
        { key: "concept", label: "Concept Building", frac: 0.28 },
        { key: "completion", label: "Subject Completion", frac: 0.14 },
        { key: "pyq", label: "PYQ Practice", frac: 0.12 },
        { key: "topictest", label: "Topic Tests", frac: 0.10 },
        { key: "mock1", label: "Mock Tests — Phase 1", frac: 0.10 },
        { key: "weak", label: "Weak Area Improvement", frac: 0.10 },
        { key: "mock2", label: "Mock Tests — Phase 2", frac: 0.08 },
        { key: "revision", label: "Final Revision", frac: 0.08 },
    ];
    let cursor = startDate;
    const phases = phaseDefs.map((p) => {
        const dur = Math.max(Math.round(totalDays * p.frac), 5);
        const start = cursor;
        const end = addDays(start, dur);
        cursor = end;
        return Object.assign(Object.assign({}, p), { start, end, durationDays: dur });
    });
    phases[phases.length - 1].end = examDate;
    return { totalDays, phases };
}
function currentPhase(roadmap) {
    const t = todayISO();
    for (const p of roadmap.phases)
        if (t >= p.start && t < p.end)
            return p;
    return roadmap.phases[roadmap.phases.length - 1];
}
function predictRank(stats) {
    const { avgMockAccuracy = 0, mockCount = 0, coveragePct = 0, retention = 0 } = stats;
    const score = (avgMockAccuracy * 0.45) + (coveragePct * 0.30) + (retention * 0.25);
    const confidence = Math.min(1, mockCount / 8);
    let rankEstimate;
    if (score >= 90)
        rankEstimate = 50;
    else if (score >= 80)
        rankEstimate = 300;
    else if (score >= 70)
        rankEstimate = 1200;
    else if (score >= 60)
        rankEstimate = 4000;
    else if (score >= 50)
        rankEstimate = 12000;
    else if (score >= 35)
        rankEstimate = 35000;
    else
        rankEstimate = 80000;
    return { score: Math.round(score), rankEstimate, confidence };
}
/* ---------------- Small UI primitives ---------------- */
function Card({ children, className = "" }) { return React.createElement("div", { className: `card ${className}` }, children); }
function Pill({ children, tone = "default" }) { return React.createElement("span", { className: `pill pill-${tone}` }, children); }
function ProgressRing({ pct, size = 84, stroke = 8, color = "#7C6BE0", label }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const off = c - (Math.min(Math.max(pct, 0), 100) / 100) * c;
    return (React.createElement("div", { className: "ring-wrap", style: { width: size, height: size } },
        React.createElement("svg", { width: size, height: size, style: { transform: "rotate(-90deg)" } },
            React.createElement("circle", { cx: size / 2, cy: size / 2, r: r, stroke: "currentColor", strokeOpacity: 0.12, strokeWidth: stroke, fill: "none" }),
            React.createElement("circle", { cx: size / 2, cy: size / 2, r: r, stroke: color, strokeWidth: stroke, fill: "none", strokeDasharray: c, strokeDashoffset: off, strokeLinecap: "round" })),
        React.createElement("div", { className: "ring-label" },
            React.createElement("span", { className: "ring-pct" },
                Math.round(pct),
                "%"),
            label && React.createElement("span", { className: "ring-sub" }, label))));
}
function Button({ children, onClick, variant = "primary", className = "", disabled, icon, spin }) {
    return (React.createElement("button", { onClick: onClick, disabled: disabled, className: `btn btn-${variant} ${className}` },
        icon && React.createElement(Ic, { name: icon, size: 16, spin: spin }),
        children));
}
function BarList({ items, unit = "" }) {
    const max = Math.max(...items.map((i) => i.value), 1);
    return (React.createElement("div", { className: "barlist" }, items.map((it, i) => (React.createElement("div", { className: "barlist-row", key: i },
        React.createElement("div", { className: "barlist-label" }, it.label),
        React.createElement("div", { className: "barlist-track" },
            React.createElement("div", { className: "barlist-fill", style: { width: `${(it.value / max) * 100}%`, background: it.color || "#7C6BE0" } })),
        React.createElement("div", { className: "barlist-value" },
            it.value,
            unit))))));
}
function LineSpark({ series, height = 140, yMax = 100 }) {
    // series: [{name, color, values:[nums]}]
    const width = 300;
    const n = Math.max(...series.map((s) => s.values.length), 1);
    const pad = 6;
    function pts(values) {
        return values.map((v, i) => {
            const x = pad + (i / Math.max(n - 1, 1)) * (width - pad * 2);
            const y = height - pad - (Math.min(v, yMax) / yMax) * (height - pad * 2);
            return `${x},${y}`;
        }).join(" ");
    }
    return (React.createElement("div", null,
        React.createElement("svg", { viewBox: `0 0 ${width} ${height}`, width: "100%", height: height, preserveAspectRatio: "none" },
            React.createElement("line", { x1: pad, y1: height - pad, x2: width - pad, y2: height - pad, stroke: "currentColor", strokeOpacity: 0.15 }),
            series.map((s, i) => React.createElement("polyline", { key: i, points: pts(s.values), fill: "none", stroke: s.color, strokeWidth: 2 }))),
        React.createElement("div", { className: "legend" }, series.map((s, i) => React.createElement("span", { key: i, className: "legend-item" },
            React.createElement("span", { className: "legend-dot", style: { background: s.color } }),
            s.name)))));
}
/* ================= MAIN APP ================= */
function App() {
    const [dark, setDark] = useState(true);
    const [tab, setTab] = useState("dashboard");
    const [navOpen, setNavOpen] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [profile, setProfile] = useState(null);
    const [progress, setProgress] = useState({});
    const [mistakes, setMistakes] = useState([]);
    const [flashcards, setFlashcards] = useState([]);
    const [mockResults, setMockResults] = useState([]);
    const [dailyLog, setDailyLog] = useState([]);
    const [usedQuestionIds, setUsedQuestionIds] = useState([]);
    const [aiCache, setAiCache] = useState({});
    const [chatHistory, setChatHistory] = useState([]);
    useEffect(() => {
        (async () => {
            setProfile(await storeGet("gpat_profile", null));
            setProgress(await storeGet("gpat_progress", {}));
            setMistakes(await storeGet("gpat_mistakes", []));
            setFlashcards(await storeGet("gpat_flashcards", []));
            setMockResults(await storeGet("gpat_mock_results", []));
            setDailyLog(await storeGet("gpat_daily_log", []));
            setUsedQuestionIds(await storeGet("gpat_used_ids", []));
            setAiCache(await storeGet("gpat_ai_cache", {}));
            setChatHistory(await storeGet("gpat_chat", []));
            const savedDark = await storeGet("gpat_dark", true);
            setDark(savedDark);
            setLoaded(true);
        })();
    }, []);
    useEffect(() => { if (loaded && profile)
        storeSet("gpat_profile", profile); }, [profile, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_progress", progress); }, [progress, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_mistakes", mistakes); }, [mistakes, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_flashcards", flashcards); }, [flashcards, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_mock_results", mockResults); }, [mockResults, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_daily_log", dailyLog); }, [dailyLog, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_used_ids", usedQuestionIds); }, [usedQuestionIds, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_ai_cache", aiCache); }, [aiCache, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_chat", chatHistory); }, [chatHistory, loaded]);
    useEffect(() => { if (loaded)
        storeSet("gpat_dark", dark); }, [dark, loaded]);
    const roadmap = useMemo(() => profile ? buildRoadmap(profile.startDate, profile.examDate) : null, [profile]);
    function logSession(subjectId, topicName, correct, total) {
        const date = todayISO();
        setDailyLog((prev) => {
            const idx = prev.findIndex((d) => d.date === date);
            if (idx === -1)
                return [...prev, { date, questions: total, correct, minutes: Math.round(total * 1.1) }];
            const copy = [...prev];
            copy[idx] = Object.assign(Object.assign({}, copy[idx]), { questions: copy[idx].questions + total, correct: copy[idx].correct + correct, minutes: copy[idx].minutes + Math.round(total * 1.1) });
            return copy;
        });
        setProgress((prev) => {
            const subj = Object.assign({}, (prev[subjectId] || {}));
            const t = subj[topicName] || { status: "not_started", correct: 0, wrong: 0, srsStage: 0, nextDue: null, lastReviewed: null };
            const nt = Object.assign(Object.assign({}, t), { status: "in_progress", correct: t.correct + correct, wrong: t.wrong + (total - correct), lastReviewed: date });
            nt.srsStage = (correct / total >= 0.7) ? Math.min(t.srsStage + 1, SRS_INTERVALS.length - 1) : 0;
            nt.nextDue = addDays(date, SRS_INTERVALS[nt.srsStage]);
            if (nt.correct + nt.wrong >= 15 && nt.correct / (nt.correct + nt.wrong) >= 0.75)
                nt.status = "mastered";
            subj[topicName] = nt;
            return Object.assign(Object.assign({}, prev), { [subjectId]: subj });
        });
    }
    function addMistake(m) { setMistakes((prev) => [Object.assign(Object.assign({}, m), { date: todayISO(), id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }), ...prev].slice(0, 500)); }
    if (!loaded)
        return React.createElement("div", { className: "app-loading" },
            React.createElement(Ic, { name: "Loader", size: 26, spin: true }));
    if (!profile)
        return React.createElement(Onboarding, { onDone: (p) => setProfile(p) });
    return (React.createElement("div", { className: dark ? "theme-dark" : "theme-light" },
        React.createElement(TopBar, { profile: profile, dark: dark, setDark: setDark, navOpen: navOpen, setNavOpen: setNavOpen }),
        React.createElement("div", { className: "layout" },
            React.createElement(SideNav, { tab: tab, setTab: setTab, navOpen: navOpen, setNavOpen: setNavOpen }),
            React.createElement("main", { className: "main" },
                tab === "dashboard" && React.createElement(Dashboard, { profile: profile, roadmap: roadmap, progress: progress, dailyLog: dailyLog, mockResults: mockResults, setTab: setTab }),
                tab === "roadmap" && React.createElement(Roadmap, { profile: profile, roadmap: roadmap }),
                tab === "subjects" && React.createElement(Subjects, { progress: progress, aiCache: aiCache, setAiCache: setAiCache }),
                tab === "practice" && React.createElement(Practice, { usedQuestionIds: usedQuestionIds, setUsedQuestionIds: setUsedQuestionIds, logSession: logSession, addMistake: addMistake, setFlashcards: setFlashcards }),
                tab === "mock" && React.createElement(MockTest, { mockResults: mockResults, setMockResults: setMockResults, addMistake: addMistake, usedQuestionIds: usedQuestionIds, setUsedQuestionIds: setUsedQuestionIds, logSession: logSession }),
                tab === "revision" && React.createElement(Revision, { progress: progress, setProgress: setProgress }),
                tab === "mistakes" && React.createElement(MistakeNotebook, { mistakes: mistakes }),
                tab === "flashcards" && React.createElement(Flashcards, { flashcards: flashcards }),
                tab === "tutor" && React.createElement(Tutor, { chatHistory: chatHistory, setChatHistory: setChatHistory }),
                tab === "analytics" && React.createElement(Analytics, { dailyLog: dailyLog, mockResults: mockResults }),
                tab === "settings" && React.createElement(SettingsPane, { profile: profile, setProfile: setProfile }))),
        React.createElement(BottomNav, { tab: tab, setTab: setTab })));
}
function Onboarding({ onDone }) {
    const [name, setName] = useState("");
    const [examDate, setExamDate] = useState(addDays(todayISO(), 240));
    return (React.createElement("div", { className: "theme-dark onboarding" },
        React.createElement("div", { className: "onboarding-box" },
            React.createElement("div", { className: "onboarding-head" },
                React.createElement("div", { className: "onboarding-icon" },
                    React.createElement(Ic, { name: "Target", size: 28 })),
                React.createElement("h1", null, "GPAT Mission Control"),
                React.createElement("p", null, "Your AI mentor for a Top 100 GPAT rank.")),
            React.createElement(Card, { className: "p-5" },
                React.createElement("label", { className: "field-label" }, "Your name"),
                React.createElement("input", { value: name, onChange: (e) => setName(e.target.value), placeholder: "e.g. Priya", className: "input" }),
                React.createElement("label", { className: "field-label mt" }, "GPAT exam date (or target date)"),
                React.createElement("input", { type: "date", value: examDate, onChange: (e) => setExamDate(e.target.value), className: "input" }),
                React.createElement("p", { className: "hint" }, "Default is ~8 months from today."),
                React.createElement(Button, { className: "w-full mt", onClick: () => onDone({ name: name || "Aspirant", startDate: todayISO(), examDate }), icon: "ChevronRight" }, "Build my 8-month roadmap")))));
}
function TopBar({ profile, dark, setDark, navOpen, setNavOpen }) {
    return (React.createElement("div", { className: "topbar" },
        React.createElement("div", { className: "topbar-inner" },
            React.createElement("div", { className: "topbar-left" },
                React.createElement("button", { className: "icon-btn mobile-only", onClick: () => setNavOpen(!navOpen) },
                    React.createElement(Ic, { name: "Menu", size: 20 })),
                React.createElement("div", { className: "brand-icon" },
                    React.createElement(Ic, { name: "Target", size: 17 })),
                React.createElement("div", { className: "brand-text" },
                    React.createElement("div", { className: "brand-title" }, "GPAT Mission Control"),
                    React.createElement("div", { className: "brand-sub" },
                        "Hi ",
                        profile.name,
                        " \u00B7 Target Top 100"))),
            React.createElement("button", { className: "icon-btn", onClick: () => setDark(!dark) },
                React.createElement(Ic, { name: dark ? "Sun" : "Moon", size: 18 })))));
}
const NAV_ITEMS = [
    { id: "dashboard", label: "Dashboard", icon: "Dashboard" }, { id: "roadmap", label: "Roadmap", icon: "Roadmap" },
    { id: "subjects", label: "Subjects", icon: "Subjects" }, { id: "practice", label: "Practice", icon: "Practice" },
    { id: "mock", label: "Mock Test", icon: "Mock" }, { id: "revision", label: "Revision (SRS)", icon: "Revision" },
    { id: "mistakes", label: "Mistake Notebook", icon: "Mistakes" }, { id: "flashcards", label: "Flashcards", icon: "Flashcards" },
    { id: "tutor", label: "AI Tutor", icon: "Tutor" }, { id: "analytics", label: "Analytics", icon: "Analytics" },
    { id: "settings", label: "Settings", icon: "Settings" },
];
const MOBILE_TABS = ["dashboard", "practice", "mock", "revision", "tutor"];
function SideNav({ tab, setTab, navOpen, setNavOpen }) {
    return (React.createElement(React.Fragment, null,
        React.createElement("aside", { className: "sidenav desktop-only" }, NAV_ITEMS.map((n) => (React.createElement("button", { key: n.id, onClick: () => setTab(n.id), className: `sidenav-item ${tab === n.id ? "active" : ""}` },
            React.createElement(Ic, { name: n.icon, size: 17 }),
            n.label)))),
        navOpen && (React.createElement("div", { className: "drawer-backdrop", onClick: () => setNavOpen(false) },
            React.createElement("div", { className: "drawer", onClick: (e) => e.stopPropagation() },
                React.createElement("div", { className: "drawer-close" },
                    React.createElement("button", { onClick: () => setNavOpen(false) },
                        React.createElement(Ic, { name: "X", size: 20 }))),
                NAV_ITEMS.map((n) => (React.createElement("button", { key: n.id, onClick: () => { setTab(n.id); setNavOpen(false); }, className: `sidenav-item ${tab === n.id ? "active" : ""}` },
                    React.createElement(Ic, { name: n.icon, size: 17 }),
                    n.label))))))));
}
function BottomNav({ tab, setTab }) {
    return (React.createElement("div", { className: "bottomnav mobile-only" }, MOBILE_TABS.map((id) => {
        const item = NAV_ITEMS.find((n) => n.id === id);
        return (React.createElement("button", { key: id, onClick: () => setTab(id), className: `bottomnav-item ${tab === id ? "active" : ""}` },
            React.createElement(Ic, { name: item.icon, size: 19 }),
            React.createElement("span", null, item.label.split(" ")[0])));
    })));
}
/* ---------------- Dashboard ---------------- */
function Dashboard({ profile, roadmap, progress, dailyLog, mockResults, setTab }) {
    const phase = currentPhase(roadmap);
    const daysLeft = daysBetween(todayISO(), profile.examDate);
    const totalTopics = Object.values(TOPICS).reduce((a, b) => a + b.length, 0);
    let completed = 0, mastered = 0;
    SUBJECTS.forEach((s) => (TOPICS[s.id] || []).forEach((t) => {
        var _a;
        const st = (_a = progress[s.id]) === null || _a === void 0 ? void 0 : _a[t];
        if (st && st.status !== "not_started")
            completed++;
        if (st && st.status === "mastered")
            mastered++;
    }));
    const coveragePct = (completed / totalTopics) * 100;
    const masteryPct = (mastered / totalTopics) * 100;
    const last7 = dailyLog.filter((d) => daysBetween(d.date, todayISO()) <= 7);
    const avgAccuracyRecent = last7.length ? Math.round(100 * last7.reduce((a, d) => a + d.correct, 0) / Math.max(1, last7.reduce((a, d) => a + d.questions, 0))) : 0;
    const avgMockAccuracy = mockResults.length ? Math.round(mockResults.slice(-5).reduce((a, m) => a + m.accuracy, 0) / Math.min(5, mockResults.length)) : 0;
    const retention = 100 - Math.min(60, Object.values(progress).reduce((acc, subj) => acc + Object.values(subj).filter((t) => t.nextDue && t.nextDue < todayISO()).length, 0) * 2);
    const rankInfo = predictRank({ avgMockAccuracy, mockCount: mockResults.length, coveragePct, retention });
    const dueToday = [];
    SUBJECTS.forEach((s) => Object.entries(progress[s.id] || {}).forEach(([topic, st]) => { if (st.nextDue && st.nextDue <= todayISO())
        dueToday.push({ subject: s.name, topic }); }));
    const streak = (() => { let s = 0, d = todayISO(); const dates = new Set(dailyLog.map((x) => x.date)); while (dates.has(d)) {
        s++;
        d = addDays(d, -1);
    } return s; })();
    const rows = SUBJECTS.map((s) => {
        const topics = TOPICS[s.id] || [];
        let correct = 0, wrong = 0;
        topics.forEach((t) => { var _a; const st = (_a = progress[s.id]) === null || _a === void 0 ? void 0 : _a[t]; if (st) {
            correct += st.correct;
            wrong += st.wrong;
        } });
        const total = correct + wrong;
        return { name: s.name, acc: total ? correct / total : null, total };
    }).filter((r) => r.total > 0);
    const weak = [...rows].sort((a, b) => a.acc - b.acc).slice(0, 3);
    const strong = [...rows].sort((a, b) => b.acc - a.acc).slice(0, 3);
    return (React.createElement("div", { className: "stack" },
        React.createElement("div", { className: "row-between wrap" },
            React.createElement("div", null,
                React.createElement("h1", { className: "h1" },
                    "Welcome back, ",
                    profile.name),
                React.createElement("p", { className: "muted" },
                    "Exam in ",
                    React.createElement("strong", null, daysLeft),
                    " days \u00B7 Phase: ",
                    React.createElement("strong", null, phase.label))),
            React.createElement(Pill, { tone: "accent" },
                React.createElement(Ic, { name: "Flame", size: 13 }),
                " ",
                streak,
                "-day streak")),
        React.createElement("div", { className: "grid-4" },
            React.createElement(Card, { className: "p-4 center-col" },
                React.createElement(ProgressRing, { pct: coveragePct, label: "coverage" }),
                React.createElement("span", { className: "muted-sm" }, "Syllabus Coverage")),
            React.createElement(Card, { className: "p-4 center-col" },
                React.createElement(ProgressRing, { pct: masteryPct, color: "#5FA777", label: "mastered" }),
                React.createElement("span", { className: "muted-sm" }, "Topics Mastered")),
            React.createElement(Card, { className: "p-4 center-col" },
                React.createElement(ProgressRing, { pct: avgAccuracyRecent, color: "#3E92CC", label: "7-day" }),
                React.createElement("span", { className: "muted-sm" }, "Recent Accuracy")),
            React.createElement(Card, { className: "p-4 center-col" },
                React.createElement(Ic, { name: "Trophy", size: 24 }),
                React.createElement("span", { className: "rank-num" },
                    "~",
                    rankInfo.rankEstimate.toLocaleString()),
                React.createElement("span", { className: "muted-sm center" },
                    "Predicted Rank Band",
                    rankInfo.confidence < 0.5 ? " (early estimate)" : ""))),
        React.createElement(Card, { className: "p-4" },
            React.createElement("div", { className: "row-between" },
                React.createElement("h3", { className: "h3" },
                    React.createElement(Ic, { name: "Clock", size: 15 }),
                    " Today's Priority Tasks"),
                React.createElement(Pill, { tone: dueToday.length ? "warn" : "good" },
                    dueToday.length,
                    " revision due")),
            React.createElement("ul", { className: "task-list" },
                dueToday.slice(0, 4).map((d, i) => (React.createElement("li", { key: i, className: "task-row" },
                    React.createElement("span", null,
                        d.topic,
                        " ",
                        React.createElement("span", { className: "muted" },
                            "\u00B7 ",
                            d.subject)),
                    React.createElement("button", { onClick: () => setTab("revision"), className: "link-btn" }, "Revise \u2192")))),
                dueToday.length === 0 && React.createElement("li", { className: "muted" },
                    "No revision due right now \u2014 continue with today's phase: ",
                    React.createElement("strong", null, phase.label),
                    ".")),
            React.createElement("div", { className: "btn-row" },
                React.createElement(Button, { variant: "subtle", onClick: () => setTab("practice"), icon: "Practice" }, "Practice"),
                React.createElement(Button, { variant: "subtle", onClick: () => setTab("mock"), icon: "Mock" }, "Mock Test"),
                React.createElement(Button, { variant: "subtle", onClick: () => setTab("tutor"), icon: "Tutor" }, "Ask AI Tutor"))),
        React.createElement("div", { className: "grid-2" },
            React.createElement(Card, { className: "p-4" },
                React.createElement("h3", { className: "h3" }, "Subject Weightage (GPAT trend)"),
                React.createElement(BarList, { items: [...SUBJECTS].sort((a, b) => b.weight - a.weight).map((s) => ({ label: s.name, value: s.weight, color: s.color })), unit: "%" })),
            React.createElement(Card, { className: "p-4" },
                React.createElement("h3", { className: "h3" }, "Weak vs Strong Areas"),
                rows.length === 0 ? React.createElement("p", { className: "muted" }, "Start practicing to see your weak & strong subjects here.") : (React.createElement("div", { className: "grid-2" },
                    React.createElement("div", null,
                        React.createElement("div", { className: "tiny-label weak" }, "Needs Work"),
                        weak.map((r, i) => React.createElement("div", { key: i, className: "ws-row" },
                            React.createElement("span", null, r.name),
                            React.createElement("span", { className: "ws-weak" },
                                Math.round(r.acc * 100),
                                "%")))),
                    React.createElement("div", null,
                        React.createElement("div", { className: "tiny-label strong" }, "Strong"),
                        strong.map((r, i) => React.createElement("div", { key: i, className: "ws-row" },
                            React.createElement("span", null, r.name),
                            React.createElement("span", { className: "ws-strong" },
                                Math.round(r.acc * 100),
                                "%"))))))))));
}
/* ---------------- Roadmap ---------------- */
function Roadmap({ profile, roadmap }) {
    const phase = currentPhase(roadmap);
    return (React.createElement("div", { className: "stack" },
        React.createElement("div", null,
            React.createElement("h1", { className: "h1" }, "Your 8-Month Roadmap"),
            React.createElement("p", { className: "muted" },
                fmtDate(profile.startDate),
                " \u2192 ",
                fmtDate(profile.examDate),
                " (",
                roadmap.totalDays,
                " days)")),
        React.createElement("div", { className: "stack-sm" }, roadmap.phases.map((p, i) => {
            const isNow = p.key === phase.key;
            const isPast = todayISO() >= p.end;
            return (React.createElement(Card, { key: i, className: `p-4 ${isNow ? "ring-active" : ""}` },
                React.createElement("div", { className: "row-between" },
                    React.createElement("div", { className: "row-gap" },
                        React.createElement("div", { className: `step-badge ${isPast ? "done" : isNow ? "active" : ""}` }, isPast ? React.createElement(Ic, { name: "Check", size: 14 }) : i + 1),
                        React.createElement("div", null,
                            React.createElement("div", { className: "bold-sm" }, p.label),
                            React.createElement("div", { className: "muted-sm" },
                                fmtDate(p.start),
                                " \u2013 ",
                                fmtDate(p.end),
                                " \u00B7 ",
                                p.durationDays,
                                "d"))),
                    isNow && React.createElement(Pill, { tone: "accent" }, "Active now")),
                React.createElement("p", { className: "muted-sm mt-sm" }, phaseDescription(p.key))));
        })),
        React.createElement(Card, { className: "p-4" },
            React.createElement("h3", { className: "h3" }, "Recommended Subject Sequencing"),
            React.createElement("div", { className: "grid-4" }, [...SUBJECTS].sort((a, b) => b.weight - a.weight).map((s, i) => React.createElement("div", { key: s.id, className: "seq-chip" },
                React.createElement("span", { className: "seq-num" }, i + 1),
                s.name))))));
}
function phaseDescription(key) {
    const d = {
        concept: "Build first-principles understanding subject by subject, starting with highest-weightage subjects.",
        completion: "Finish remaining topics across all 16 subjects so full syllabus is touched at least once.",
        pyq: "Solve previous-year questions (2010–2025) subject-wise to internalize patterns and repeated concepts.",
        topictest: "Timed topic-wise tests to convert theory into exam-speed recall.",
        mock1: "First round of full-length mocks under real GPAT conditions to baseline your rank band.",
        weak: "Focused sprints on your 3 weakest subjects/topics using spaced repetition.",
        mock2: "Higher-frequency mocks simulating exam-day pressure, refining strategy/time allocation.",
        revision: "High-yield final revision: flashcards, mnemonics, mistake notebook — no new topics.",
    };
    return d[key] || "";
}
/* ---------------- Subjects & Topic Detail ---------------- */
function Subjects({ progress, aiCache, setAiCache }) {
    const [openSubject, setOpenSubject] = useState(null);
    const [openTopic, setOpenTopic] = useState(null);
    const [search, setSearch] = useState("");
    if (openTopic)
        return React.createElement(TopicDetail, { subjectId: openSubject, topic: openTopic, onBack: () => setOpenTopic(null), aiCache: aiCache, setAiCache: setAiCache });
    return (React.createElement("div", { className: "stack" },
        React.createElement("div", null,
            React.createElement("h1", { className: "h1" }, "Subjects"),
            React.createElement("div", { className: "search-wrap" },
                React.createElement(Ic, { name: "Search", size: 15, className: "search-ic" }),
                React.createElement("input", { value: search, onChange: (e) => setSearch(e.target.value), placeholder: "Search topics...", className: "input pl-search" }))),
        !openSubject && !search && (React.createElement("div", { className: "grid-2" }, SUBJECTS.map((s) => {
            const topics = TOPICS[s.id] || [];
            const done = topics.filter((t) => { var _a, _b; return ((_b = (_a = progress[s.id]) === null || _a === void 0 ? void 0 : _a[t]) === null || _b === void 0 ? void 0 : _b.status) && progress[s.id][t].status !== "not_started"; }).length;
            return (React.createElement(Card, { key: s.id, className: "p-4" },
                React.createElement("button", { onClick: () => setOpenSubject(s.id), className: "subject-card-btn" },
                    React.createElement("div", { className: "row-between" },
                        React.createElement("div", { className: "bold-sm" }, s.name),
                        React.createElement(Pill, null,
                            s.weight,
                            "% weightage")),
                    React.createElement("div", { className: "track" },
                        React.createElement("div", { className: "track-fill", style: { width: `${(done / topics.length) * 100}%`, background: s.color } })),
                    React.createElement("div", { className: "muted-sm mt-xs" },
                        done,
                        "/",
                        topics.length,
                        " topics touched"))));
        }))),
        (openSubject || search) && (React.createElement("div", { className: "stack-sm" },
            !search && React.createElement("button", { onClick: () => setOpenSubject(null), className: "link-btn" },
                React.createElement(Ic, { name: "ChevronLeft", size: 15 }),
                "All subjects"),
            SUBJECTS.filter((s) => !openSubject || s.id === openSubject).map((s) => {
                const topics = (TOPICS[s.id] || []).filter((t) => !search || t.toLowerCase().includes(search.toLowerCase()));
                if (search && topics.length === 0)
                    return null;
                return (React.createElement("div", { key: s.id },
                    search && React.createElement("div", { className: "tiny-label mt" }, s.name),
                    topics.map((t) => {
                        var _a;
                        const st = (_a = progress[s.id]) === null || _a === void 0 ? void 0 : _a[t];
                        const status = (st === null || st === void 0 ? void 0 : st.status) || "not_started";
                        return (React.createElement(Card, { key: t, className: "p-3 mb-xs" },
                            React.createElement("button", { onClick: () => { setOpenSubject(s.id); setOpenTopic(t); }, className: "topic-row-btn" },
                                React.createElement("div", null,
                                    React.createElement("div", { className: "bold-sm" }, t),
                                    React.createElement("div", { className: "muted-sm" }, s.name)),
                                React.createElement(Pill, { tone: status === "mastered" ? "good" : status === "in_progress" ? "warn" : "default" }, status === "mastered" ? "Mastered" : status === "in_progress" ? "In progress" : "Not started"))));
                    })));
            })))));
}
function TopicDetail({ subjectId, topic, onBack, aiCache, setAiCache }) {
    var _a, _b, _c, _d, _e;
    const subject = SUBJECTS.find((s) => s.id === subjectId);
    const flagshipKey = `${subjectId}-${topic}`;
    const content = FLAGSHIP_CONTENT[flagshipKey] || aiCache[flagshipKey];
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    async function generate() {
        setLoading(true);
        setError(null);
        try {
            const prompt = `Generate exhaustive GPAT (Indian Graduate Pharmacy Aptitude Test) exam-prep notes for the topic "${topic}" within subject "${subject.name}". Respond ONLY with valid JSON (no markdown fences), schema: {"theory":"...","concepts":["..."],"mnemonic":"...","table":[["h1","h2","h3"],["r1","r2","r3"]],"clinical":"...","highYield":["..."],"examTricks":["..."],"faqs":[{"q":"...","a":"..."}],"pyqTrend":"...","expectedQuestions":["..."],"revisionSummary":"..."}`;
            const text = await callClaude(prompt, { system: "You are an expert GPAT mentor and pharmacist-educator. Be precise and exam-focused. Output strict JSON only.", maxTokens: 1400 });
            const json = extractJson(text);
            if (!json)
                throw new Error("parse-fail");
            setAiCache((prev) => (Object.assign(Object.assign({}, prev), { [flagshipKey]: json })));
        }
        catch (e) {
            setError(e.code === "NO_KEY" ? "Add your Anthropic API key in Settings to generate notes for new topics." : "Couldn't generate notes right now — try again.");
        }
        finally {
            setLoading(false);
        }
    }
    return (React.createElement("div", { className: "stack max-2xl" },
        React.createElement("button", { onClick: onBack, className: "link-btn" },
            React.createElement(Ic, { name: "ChevronLeft", size: 15 }),
            "Back to ",
            subject.name),
        React.createElement("div", null,
            React.createElement("h1", { className: "h2" }, topic),
            React.createElement("p", { className: "muted-sm" }, subject.name)),
        !content && (React.createElement(Card, { className: "p-6 center-col" },
            React.createElement(Ic, { name: "Sparkles", size: 26 }),
            React.createElement("p", { className: "muted mt-sm" }, "Full notes for this topic haven't been generated yet."),
            React.createElement(Button, { onClick: generate, disabled: loading, icon: loading ? "Loader" : "Sparkles", spin: loading, className: "mt-sm" }, loading ? "Generating..." : "Generate complete notes"),
            error && React.createElement("p", { className: "err-text" }, error))),
        content && (React.createElement("div", { className: "stack-sm" },
            React.createElement(Section, { title: "Theory" }, content.theory),
            React.createElement(Section, { title: "Important Concepts" },
                React.createElement("ul", { className: "ul" }, (_a = content.concepts) === null || _a === void 0 ? void 0 : _a.map((c, i) => React.createElement("li", { key: i }, c)))),
            React.createElement(Section, { title: "Memory Trick / Mnemonic" },
                React.createElement("em", null, content.mnemonic)),
            content.table && React.createElement(Section, { title: "Quick Reference Table" },
                React.createElement("div", { className: "table-wrap" },
                    React.createElement("table", { className: "mini-table" },
                        React.createElement("tbody", null, content.table.map((row, ri) => React.createElement("tr", { key: ri, className: ri === 0 ? "th-row" : "" }, row.map((cell, ci) => React.createElement("td", { key: ci }, cell)))))))),
            React.createElement(Section, { title: "Clinical Correlation" }, content.clinical),
            React.createElement(Section, { title: "High Yield Notes" },
                React.createElement("ul", { className: "ul" }, (_b = content.highYield) === null || _b === void 0 ? void 0 : _b.map((c, i) => React.createElement("li", { key: i }, c)))),
            React.createElement(Section, { title: "Exam Tricks" },
                React.createElement("ul", { className: "ul" }, (_c = content.examTricks) === null || _c === void 0 ? void 0 : _c.map((c, i) => React.createElement("li", { key: i }, c)))),
            React.createElement(Section, { title: "FAQs" },
                React.createElement("div", { className: "stack-xs" }, (_d = content.faqs) === null || _d === void 0 ? void 0 : _d.map((f, i) => React.createElement("div", { key: i },
                    React.createElement("div", { className: "bold-sm" }, f.q),
                    React.createElement("div", { className: "muted" }, f.a))))),
            React.createElement(Section, { title: "Previous Year Trend Analysis" }, content.pyqTrend),
            React.createElement(Section, { title: "Expected Questions" },
                React.createElement("ul", { className: "ul" }, (_e = content.expectedQuestions) === null || _e === void 0 ? void 0 : _e.map((c, i) => React.createElement("li", { key: i }, c)))),
            React.createElement(Section, { title: "Revision Summary" }, content.revisionSummary)))));
}
function Section({ title, children }) { return React.createElement(Card, { className: "p-4" },
    React.createElement("h3", { className: "section-title" }, title),
    React.createElement("div", { className: "section-body" }, children)); }
/* ---------------- Practice ---------------- */
function Practice({ usedQuestionIds, setUsedQuestionIds, logSession, addMistake, setFlashcards }) {
    const [subjectId, setSubjectId] = useState(SUBJECTS[0].id);
    const [topic, setTopic] = useState(TOPICS[SUBJECTS[0].id][0]);
    const [difficulty, setDifficulty] = useState("mixed");
    const [count, setCount] = useState(10);
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => { setTopic(TOPICS[subjectId][0]); }, [subjectId]);
    async function startSession() {
        setLoading(true);
        setError(null);
        try {
            let pool = SEED_QUESTIONS.filter((q) => q.subject === subjectId && q.topic === topic && !usedQuestionIds.includes(q.id));
            const needed = count - pool.length;
            if (needed > 0) {
                try {
                    const prompt = `Generate ${needed} unique GPAT MCQ practice questions for subject "${SUBJECTS.find((s) => s.id === subjectId).name}", topic "${topic}", difficulty "${difficulty === "mixed" ? "mixed easy/medium/hard" : difficulty}". Include realistic formats (some numerical/clinical/assertion-reason where natural). Respond ONLY with a valid JSON array, schema per item: {"q":"...","options":["A","B","C","D"],"correct":0,"explanation":"...","whyOthersWrong":"...","shortcut":"...","mnemonic":"...","difficulty":"easy|medium|hard"}`;
                    const text = await callClaude(prompt, { system: "You are an expert GPAT question setter. Ensure factual pharmacy accuracy. Output strict JSON array only.", maxTokens: 2200 });
                    const json = extractJson(text);
                    if (json && Array.isArray(json))
                        json.forEach((q, i) => pool.push(Object.assign(Object.assign({}, q), { id: `ai-${Date.now()}-${i}`, subject: subjectId, topic, pyqRef: "AI-generated (GPAT pattern)" })));
                }
                catch (e) {
                    if (e.code === "NO_KEY" && pool.length === 0)
                        throw e;
                }
            }
            if (pool.length === 0)
                throw new Error("no-questions");
            pool = pool.slice(0, count);
            setSession({ questions: pool, idx: 0, answers: [], correctCount: 0 });
        }
        catch (e) {
            setError(e.code === "NO_KEY" ? "No seed questions left for this topic — add an Anthropic API key in Settings to generate more." : "Couldn't build a question set — try again.");
        }
        finally {
            setLoading(false);
        }
    }
    function answer(optionIdx) {
        const q = session.questions[session.idx];
        const isCorrect = optionIdx === q.correct;
        const newAnswers = [...session.answers, { q, chosen: optionIdx, isCorrect }];
        if (!isCorrect)
            addMistake({ subject: SUBJECTS.find((s) => s.id === subjectId).name, topic, question: q.q, correctAnswer: q.options[q.correct], chosenAnswer: q.options[optionIdx], explanation: q.explanation, pyqRef: q.pyqRef });
        if (q.id.startsWith("seed"))
            setUsedQuestionIds((prev) => [...prev, q.id]);
        setSession(Object.assign(Object.assign({}, session), { answers: newAnswers, correctCount: session.correctCount + (isCorrect ? 1 : 0) }));
    }
    function next() {
        if (session.idx + 1 >= session.questions.length)
            logSession(subjectId, topic, session.correctCount, session.questions.length);
        setSession(Object.assign(Object.assign({}, session), { idx: session.idx + 1 }));
    }
    function saveAsFlashcard(q) { setFlashcards((prev) => [...prev, { id: `fc-${Date.now()}`, front: q.q, back: `${q.options[q.correct]} — ${q.explanation}`, subject: SUBJECTS.find((s) => s.id === subjectId).name }]); }
    if (session && session.idx < session.questions.length) {
        const q = session.questions[session.idx];
        const already = session.answers[session.idx];
        return (React.createElement("div", { className: "stack max-xl" },
            React.createElement("div", { className: "row-between muted-sm" },
                React.createElement("span", null,
                    "Question ",
                    session.idx + 1,
                    " / ",
                    session.questions.length),
                React.createElement(Pill, { tone: q.difficulty === "hard" ? "bad" : q.difficulty === "easy" ? "good" : "warn" }, q.difficulty || difficulty)),
            React.createElement(Card, { className: "p-4" },
                React.createElement("p", { className: "bold-sm mb-sm" }, q.q),
                React.createElement("div", { className: "stack-xs" }, q.options.map((opt, i) => {
                    let cls = "opt";
                    if (already) {
                        if (i === q.correct)
                            cls = "opt opt-correct";
                        else if (i === already.chosen)
                            cls = "opt opt-wrong";
                    }
                    return React.createElement("button", { key: i, disabled: !!already, onClick: () => answer(i), className: cls }, opt);
                }))),
            already && (React.createElement(Card, { className: "p-4 stack-xs" },
                React.createElement("div", { className: `row-gap bold-sm ${already.isCorrect ? "good-text" : "bad-text"}` },
                    React.createElement(Ic, { name: already.isCorrect ? "Check" : "XCircle", size: 16 }),
                    already.isCorrect ? "Correct" : "Incorrect"),
                React.createElement("p", null,
                    React.createElement("strong", null, "Explanation:"),
                    " ",
                    q.explanation),
                q.whyOthersWrong && React.createElement("p", null,
                    React.createElement("strong", null, "Why others are wrong:"),
                    " ",
                    q.whyOthersWrong),
                q.shortcut && React.createElement("p", null,
                    React.createElement("strong", null, "Shortcut:"),
                    " ",
                    q.shortcut),
                q.mnemonic && React.createElement("p", null,
                    React.createElement("strong", null, "Memory trick:"),
                    " ",
                    q.mnemonic),
                q.pyqRef && React.createElement("p", { className: "muted-sm" },
                    "Reference: ",
                    q.pyqRef),
                React.createElement("div", { className: "btn-row" },
                    React.createElement(Button, { variant: "subtle", onClick: () => saveAsFlashcard(q), icon: "Bookmark" }, "Save as flashcard"),
                    React.createElement(Button, { onClick: next, icon: "ChevronRight" }, "Next"))))));
    }
    if (session && session.idx >= session.questions.length) {
        const acc = Math.round(100 * session.correctCount / session.questions.length);
        return (React.createElement(Card, { className: "p-6 max-md center-col" },
            React.createElement(Ic, { name: "Award", size: 32 }),
            React.createElement("h2", { className: "h2" }, "Session complete"),
            React.createElement("p", { className: "big-num" },
                acc,
                "%"),
            React.createElement("p", { className: "muted" },
                session.correctCount,
                " / ",
                session.questions.length,
                " correct \u2014 ",
                topic),
            React.createElement(Button, { className: "w-full mt-sm", onClick: () => setSession(null) }, "Practice another topic")));
    }
    return (React.createElement("div", { className: "stack max-md" },
        React.createElement("h1", { className: "h1" }, "Practice"),
        React.createElement(Card, { className: "p-4 stack-xs" },
            React.createElement("label", { className: "field-label" }, "Subject"),
            React.createElement("select", { value: subjectId, onChange: (e) => setSubjectId(e.target.value), className: "input" }, SUBJECTS.map((s) => React.createElement("option", { key: s.id, value: s.id }, s.name))),
            React.createElement("label", { className: "field-label mt" }, "Topic"),
            React.createElement("select", { value: topic, onChange: (e) => setTopic(e.target.value), className: "input" }, TOPICS[subjectId].map((t) => React.createElement("option", { key: t, value: t }, t))),
            React.createElement("div", { className: "grid-2 mt" },
                React.createElement("div", null,
                    React.createElement("label", { className: "field-label" }, "Difficulty"),
                    React.createElement("select", { value: difficulty, onChange: (e) => setDifficulty(e.target.value), className: "input" },
                        React.createElement("option", { value: "mixed" }, "Mixed"),
                        React.createElement("option", { value: "easy" }, "Easy"),
                        React.createElement("option", { value: "medium" }, "Medium"),
                        React.createElement("option", { value: "hard" }, "Difficult"))),
                React.createElement("div", null,
                    React.createElement("label", { className: "field-label" }, "No. of Questions"),
                    React.createElement("select", { value: count, onChange: (e) => setCount(Number(e.target.value)), className: "input" }, [5, 10, 15, 20].map((n) => React.createElement("option", { key: n, value: n }, n))))),
            React.createElement(Button, { className: "w-full mt", onClick: startSession, disabled: loading, icon: loading ? "Loader" : "Zap", spin: loading }, loading ? "Building question set..." : "Start Practice"),
            error && React.createElement("p", { className: "err-text" }, error),
            React.createElement("p", { className: "hint" }, "Uses verified PYQ-derived seed questions first, then generates fresh GPAT-pattern questions with AI (needs an API key in Settings) so you never repeat a question."))));
}
/* ---------------- Mock Test ---------------- */
function MockTest({ mockResults, setMockResults, addMistake, usedQuestionIds, setUsedQuestionIds, logSession }) {
    const [stage, setStage] = useState("setup");
    const [questions, setQuestions] = useState([]);
    const [idx, setIdx] = useState(0);
    const [answers, setAnswers] = useState({});
    const [secondsLeft, setSecondsLeft] = useState(180 * 60);
    const [error, setError] = useState(null);
    const timerRef = useRef(null);
    useEffect(() => {
        if (stage === "running") {
            timerRef.current = setInterval(() => setSecondsLeft((s) => { if (s <= 1) {
                clearInterval(timerRef.current);
                finish();
                return 0;
            } return s - 1; }), 1000);
            return () => clearInterval(timerRef.current);
        }
    }, [stage]);
    async function buildMock() {
        setStage("loading");
        setError(null);
        try {
            const totalQ = 30;
            const bySubjectCount = SUBJECTS.map((s) => ({ id: s.id, name: s.name, n: Math.max(1, Math.round((s.weight / 100) * totalQ)) }));
            let pool = [];
            for (const s of bySubjectCount) {
                const seeds = SEED_QUESTIONS.filter((q) => q.subject === s.id && !usedQuestionIds.includes(q.id)).slice(0, s.n);
                pool.push(...seeds.map((q) => (Object.assign(Object.assign({}, q), { subjectName: s.name }))));
                const remaining = s.n - seeds.length;
                if (remaining > 0 && getApiKey()) {
                    const topics = TOPICS[s.id];
                    const topic = topics[Math.floor(Math.random() * topics.length)];
                    try {
                        const prompt = `Generate ${remaining} GPAT MCQ exam-pattern questions for subject "${s.name}" (topic focus: "${topic}"), difficulty mixed. Respond ONLY as a valid JSON array, schema per item: {"q":"...","options":["A","B","C","D"],"correct":0,"explanation":"...","whyOthersWrong":"...","shortcut":"...","mnemonic":"...","difficulty":"easy|medium|hard"}`;
                        const text = await callClaude(prompt, { system: "You are an expert GPAT question setter. Output strict JSON array only, factually accurate.", maxTokens: 1800 });
                        const json = extractJson(text);
                        if (json && Array.isArray(json))
                            pool.push(...json.map((q, i) => (Object.assign(Object.assign({}, q), { id: `mock-ai-${s.id}-${Date.now()}-${i}`, subject: s.id, subjectName: s.name, topic, pyqRef: "AI-generated" }))));
                    }
                    catch (e) { /* skip AI fill for this subject */ }
                }
            }
            pool = pool.sort(() => Math.random() - 0.5).slice(0, totalQ);
            if (pool.length === 0)
                throw new Error("empty");
            setQuestions(pool);
            setAnswers({});
            setIdx(0);
            setSecondsLeft(Math.round(180 * 60 * (pool.length / 125)));
            setStage("running");
        }
        catch (e) {
            setError("Couldn't build the mock test. Try again.");
            setStage("setup");
        }
    }
    function selectAnswer(qid, optIdx) { setAnswers((prev) => (Object.assign(Object.assign({}, prev), { [qid]: optIdx }))); }
    function finish() {
        let correct = 0, wrong = 0, unattempted = 0;
        const subjectBreak = {};
        questions.forEach((q) => {
            const chosen = answers[q.id];
            const sName = q.subjectName;
            subjectBreak[sName] = subjectBreak[sName] || { correct: 0, total: 0 };
            subjectBreak[sName].total++;
            if (chosen === undefined) {
                unattempted++;
                return;
            }
            if (chosen === q.correct) {
                correct++;
                subjectBreak[sName].correct++;
            }
            else {
                wrong++;
                addMistake({ subject: sName, topic: q.topic, question: q.q, correctAnswer: q.options[q.correct], chosenAnswer: q.options[chosen], explanation: q.explanation, pyqRef: q.pyqRef || "Mock test" });
            }
        });
        const marks = correct * 4 - wrong * 1;
        const maxMarks = questions.length * 4;
        const accuracy = Math.round(100 * correct / questions.length);
        const result = { date: todayISO(), correct, wrong, unattempted, marks, maxMarks, accuracy, subjectBreak, totalQ: questions.length };
        setMockResults((prev) => [...prev, result]);
        logSession("mock", "Full Mock Test", correct, questions.length);
        setUsedQuestionIds((prev) => [...prev, ...questions.filter((q) => q.id.startsWith("seed")).map((q) => q.id)]);
        setStage("result");
    }
    if (stage === "setup") {
        return (React.createElement("div", { className: "stack max-md" },
            React.createElement("h1", { className: "h1" }, "Mock Test"),
            React.createElement(Card, { className: "p-4 stack-xs" },
                React.createElement("p", null,
                    "Official-pattern simulation: subject composition weighted like the real GPAT, ",
                    React.createElement("strong", null, "+4 / \u22121"),
                    " marking. A condensed 30-question version keeps each mock practical to repeat often."),
                React.createElement("ul", { className: "ul muted-sm" },
                    React.createElement("li", null, "Randomized order each time"),
                    React.createElement("li", null, "Live countdown timer, auto-submits at zero"),
                    React.createElement("li", null, "Full subject/mistake analysis + rank prediction after")),
                React.createElement(Button, { className: "w-full mt", onClick: buildMock, icon: "Mock" }, "Start Mock Test"),
                error && React.createElement("p", { className: "err-text" }, error)),
            mockResults.length > 0 && React.createElement(Card, { className: "p-4" },
                React.createElement("h3", { className: "h3" }, "Past Mocks (accuracy %)"),
                React.createElement(LineSpark, { series: [{ name: "Accuracy", color: "#7C6BE0", values: mockResults.map((m) => m.accuracy) }] }))));
    }
    if (stage === "loading")
        return React.createElement("div", { className: "center-col pad-lg" },
            React.createElement(Ic, { name: "Loader", size: 28, spin: true }),
            React.createElement("p", { className: "muted mt-sm" }, "Assembling your mock test..."));
    if (stage === "running") {
        const q = questions[idx];
        const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
        const ss = String(secondsLeft % 60).padStart(2, "0");
        return (React.createElement("div", { className: "stack max-xl" },
            React.createElement("div", { className: "row-between sticky-bar" },
                React.createElement(Pill, null, q.subjectName),
                React.createElement(Pill, { tone: secondsLeft < 60 ? "bad" : "default" },
                    React.createElement(Ic, { name: "Clock", size: 12 }),
                    mm,
                    ":",
                    ss)),
            React.createElement("div", { className: "muted-sm" },
                "Question ",
                idx + 1,
                " / ",
                questions.length),
            React.createElement(Card, { className: "p-4" },
                React.createElement("p", { className: "bold-sm mb-sm" }, q.q),
                React.createElement("div", { className: "stack-xs" }, q.options.map((opt, i) => React.createElement("button", { key: i, onClick: () => selectAnswer(q.id, i), className: `opt ${answers[q.id] === i ? "opt-selected" : ""}` }, opt)))),
            React.createElement("div", { className: "row-between" },
                React.createElement(Button, { variant: "outline", disabled: idx === 0, onClick: () => setIdx(idx - 1), icon: "ChevronLeft" }, "Previous"),
                idx + 1 < questions.length ? React.createElement(Button, { onClick: () => setIdx(idx + 1), icon: "ChevronRight" }, "Next") : React.createElement(Button, { variant: "danger", onClick: finish, icon: "Mock" }, "Submit Test")),
            React.createElement("div", { className: "grid-10" }, questions.map((qq, i) => React.createElement("button", { key: i, onClick: () => setIdx(i), className: `qnum ${i === idx ? "qnum-active" : answers[qq.id] !== undefined ? "qnum-done" : ""}` }, i + 1)))));
    }
    const last = mockResults[mockResults.length - 1];
    const subjRows = Object.entries(last.subjectBreak).map(([name, v]) => ({ label: name, value: Math.round(100 * v.correct / v.total) }));
    const rankInfo = predictRank({ avgMockAccuracy: last.accuracy, mockCount: mockResults.length, coveragePct: 50, retention: 70 });
    return (React.createElement("div", { className: "stack max-lg" },
        React.createElement(Card, { className: "p-5 center-col" },
            React.createElement(Ic, { name: "Award", size: 28 }),
            React.createElement("h2", { className: "h2" }, "Mock Test Result"),
            React.createElement("p", { className: "big-num" },
                last.marks,
                " / ",
                last.maxMarks),
            React.createElement("p", { className: "muted" },
                last.correct,
                " correct \u00B7 ",
                last.wrong,
                " wrong \u00B7 ",
                last.unattempted,
                " unattempted \u00B7 ",
                last.accuracy,
                "% accuracy"),
            React.createElement("div", { className: "rank-badge" },
                React.createElement(Ic, { name: "Trophy", size: 15 }),
                " Estimated rank band: ~",
                rankInfo.rankEstimate.toLocaleString())),
        React.createElement(Card, { className: "p-4" },
            React.createElement("h3", { className: "h3" }, "Subject-wise Analysis"),
            React.createElement(BarList, { items: subjRows, unit: "%" })),
        React.createElement(Card, { className: "p-4 stack-xs" },
            React.createElement("h3", { className: "h3" }, "Improvement Suggestions"),
            subjRows.filter((r) => r.value < 60).map((r, i) => React.createElement("p", { key: i },
                "\u2022 Prioritize ",
                React.createElement("strong", null, r.label),
                " this week \u2014 accuracy ",
                r.value,
                "% is below target.")),
            last.unattempted > 0 && React.createElement("p", null,
                "\u2022 ",
                last.unattempted,
                " unattempted questions \u2014 work on pacing."),
            subjRows.every((r) => r.value >= 60) && React.createElement("p", null, "\u2022 Solid all-round performance \u2014 shift focus to speed and difficult questions now.")),
        React.createElement(Button, { className: "w-full", onClick: () => setStage("setup") }, "Back to Mock Test Home")));
}
/* ---------------- Revision (SRS) ---------------- */
function Revision({ progress, setProgress }) {
    const dueList = [];
    SUBJECTS.forEach((s) => Object.entries(progress[s.id] || {}).forEach(([topic, st]) => { if (st.nextDue)
        dueList.push({ subjId: s.id, subjName: s.name, topic, st }); }));
    dueList.sort((a, b) => (a.st.nextDue > b.st.nextDue ? 1 : -1));
    const today = dueList.filter((d) => d.st.nextDue <= todayISO());
    const upcoming = dueList.filter((d) => d.st.nextDue > todayISO()).slice(0, 8);
    function markReviewed(subjId, topic, gotIt) {
        setProgress((prev) => {
            const subj = Object.assign({}, (prev[subjId] || {}));
            const t = Object.assign({}, subj[topic]);
            t.srsStage = gotIt ? Math.min(t.srsStage + 1, SRS_INTERVALS.length - 1) : 0;
            t.nextDue = addDays(todayISO(), SRS_INTERVALS[t.srsStage]);
            t.lastReviewed = todayISO();
            subj[topic] = t;
            return Object.assign(Object.assign({}, prev), { [subjId]: subj });
        });
    }
    return (React.createElement("div", { className: "stack max-xl" },
        React.createElement("div", null,
            React.createElement("h1", { className: "h1" }, "Revision Queue"),
            React.createElement("p", { className: "muted" }, "Spaced repetition: 1\u21923\u21927\u219215\u219230\u219260\u219290 days. Weak topics are always prioritized first.")),
        React.createElement(Card, { className: "p-4" },
            React.createElement("h3", { className: "h3" },
                React.createElement(Ic, { name: "Revision", size: 15 }),
                " Due Today (",
                today.length,
                ")"),
            today.length === 0 && React.createElement("p", { className: "muted" }, "Nothing due today. Practice new topics to build your queue."),
            React.createElement("div", { className: "stack-xs" }, today.map((d, i) => (React.createElement("div", { key: i, className: "due-row" },
                React.createElement("div", null,
                    React.createElement("div", { className: "bold-sm" }, d.topic),
                    React.createElement("div", { className: "muted-sm" },
                        d.subjName,
                        " \u00B7 Stage ",
                        d.st.srsStage + 1,
                        "/",
                        SRS_INTERVALS.length)),
                React.createElement("div", { className: "btn-row" },
                    React.createElement("button", { onClick: () => markReviewed(d.subjId, d.topic, false), className: "icon-btn-round bad" },
                        React.createElement(Ic, { name: "XCircle", size: 16 })),
                    React.createElement("button", { onClick: () => markReviewed(d.subjId, d.topic, true), className: "icon-btn-round good" },
                        React.createElement(Ic, { name: "Check", size: 16 })))))))),
        React.createElement(Card, { className: "p-4" },
            React.createElement("h3", { className: "h3" }, "Upcoming Revision"),
            React.createElement("div", { className: "stack-xs" },
                upcoming.map((d, i) => React.createElement("div", { key: i, className: "row-between upcoming-row" },
                    React.createElement("span", null,
                        d.topic,
                        " ",
                        React.createElement("span", { className: "muted" },
                            "\u00B7 ",
                            d.subjName)),
                    React.createElement("span", { className: "muted-sm" }, fmtDate(d.st.nextDue)))),
                upcoming.length === 0 && React.createElement("p", { className: "muted" }, "No upcoming items yet \u2014 keep practicing!")))));
}
/* ---------------- Mistake Notebook ---------------- */
function MistakeNotebook({ mistakes }) {
    const [filter, setFilter] = useState("all");
    const filtered = filter === "all" ? mistakes : mistakes.filter((m) => m.subject === filter);
    const subjects = [...new Set(mistakes.map((m) => m.subject))];
    return (React.createElement("div", { className: "stack max-xl" },
        React.createElement("div", null,
            React.createElement("h1", { className: "h1" }, "Mistake Notebook"),
            React.createElement("p", { className: "muted" }, "Every wrong answer, automatically logged with explanations.")),
        React.createElement("div", { className: "chip-row" },
            React.createElement("button", { onClick: () => setFilter("all"), className: `chip ${filter === "all" ? "chip-active" : ""}` },
                "All (",
                mistakes.length,
                ")"),
            subjects.map((s) => React.createElement("button", { key: s, onClick: () => setFilter(s), className: `chip ${filter === s ? "chip-active" : ""}` }, s))),
        React.createElement("div", { className: "stack-xs" },
            filtered.length === 0 && React.createElement("p", { className: "muted" }, "No mistakes logged yet in this filter \u2014 nice!"),
            filtered.map((m) => (React.createElement(Card, { key: m.id, className: "p-3" },
                React.createElement("div", { className: "row-between" },
                    React.createElement("p", { className: "bold-sm" }, m.question),
                    React.createElement(Pill, { tone: "bad" }, m.subject)),
                React.createElement("p", { className: "muted-sm" },
                    m.topic,
                    " \u00B7 ",
                    fmtDate(m.date)),
                React.createElement("p", { className: "mt-xs" },
                    React.createElement("span", { className: "bad-text" }, "Your answer:"),
                    " ",
                    m.chosenAnswer),
                React.createElement("p", null,
                    React.createElement("span", { className: "good-text" }, "Correct:"),
                    " ",
                    m.correctAnswer),
                React.createElement("p", { className: "muted mt-xs" }, m.explanation)))))));
}
/* ---------------- Flashcards ---------------- */
function Flashcards({ flashcards }) {
    const [idx, setIdx] = useState(0);
    const [flipped, setFlipped] = useState(false);
    if (flashcards.length === 0)
        return (React.createElement("div", { className: "max-md" },
            React.createElement("h1", { className: "h1" }, "Flashcards"),
            React.createElement(Card, { className: "p-6 center-col" },
                React.createElement(Ic, { name: "Flashcards", size: 28 }),
                React.createElement("p", { className: "muted mt-sm" }, "Flashcards are created automatically when you save one from Practice."))));
    const card = flashcards[idx % flashcards.length];
    return (React.createElement("div", { className: "stack max-md" },
        React.createElement("h1", { className: "h1" },
            "Flashcards (",
            flashcards.length,
            ")"),
        React.createElement("div", { onClick: () => setFlipped(!flipped) },
            React.createElement(Card, { className: "p-6 flash-card center-col" },
                React.createElement(Pill, null, card.subject),
                React.createElement("p", { className: "bold-sm mt-sm" }, flipped ? card.back : card.front),
                React.createElement("p", { className: "muted-sm mt-sm" },
                    "Tap to ",
                    flipped ? "see question" : "reveal answer"))),
        React.createElement("div", { className: "row-between" },
            React.createElement(Button, { variant: "outline", onClick: () => { setFlipped(false); setIdx((idx - 1 + flashcards.length) % flashcards.length); }, icon: "ChevronLeft" }, "Prev"),
            React.createElement(Button, { variant: "outline", onClick: () => { setFlipped(false); setIdx((idx + 1) % flashcards.length); }, icon: "ChevronRight" }, "Next"))));
}
/* ---------------- AI Tutor ---------------- */
function Tutor({ chatHistory, setChatHistory }) {
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const bottomRef = useRef(null);
    useEffect(() => { var _a; (_a = bottomRef.current) === null || _a === void 0 ? void 0 : _a.scrollIntoView({ behavior: "smooth" }); }, [chatHistory, loading]);
    async function send() {
        if (!input.trim() || loading)
            return;
        const userMsg = { role: "user", content: input.trim() };
        const newHistory = [...chatHistory, userMsg];
        setChatHistory(newHistory);
        setInput("");
        setLoading(true);
        try {
            const prompt = newHistory.map((m) => `${m.role === "user" ? "Student" : "Mentor"}: ${m.content}`).join("\n\n") + "\n\nMentor:";
            const text = await callClaude(prompt, { system: "You are an expert GPAT mentor, pharmacist, and exam coach. Answer precisely with exam-relevant depth and, where useful, a quick mnemonic. Keep answers focused and well-structured. Don't fabricate specific PYQ years you aren't certain of.", maxTokens: 900 });
            setChatHistory([...newHistory, { role: "assistant", content: text }]);
        }
        catch (e) {
            const msg = e.code === "NO_KEY" ? "Add your Anthropic API key in Settings to chat with the AI tutor." : "Couldn't reach the AI tutor right now. Please try again.";
            setChatHistory([...newHistory, { role: "assistant", content: msg }]);
        }
        finally {
            setLoading(false);
        }
    }
    return (React.createElement("div", { className: "tutor-wrap" },
        React.createElement("div", { className: "mb-sm" },
            React.createElement("h1", { className: "h1" }, "AI Tutor"),
            React.createElement("p", { className: "muted-sm" }, "Ask any GPAT doubt \u2014 mechanisms, reactions, jurisprudence, numericals, anything.")),
        React.createElement("div", { className: "tutor-messages" },
            chatHistory.length === 0 && React.createElement(Card, { className: "p-4 muted" }, "Try: \"Explain ACE inhibitor mechanism with a mnemonic\" or \"What's frequently asked from Schedule H1?\""),
            chatHistory.map((m, i) => React.createElement("div", { key: i, className: `msg-row ${m.role === "user" ? "right" : "left"}` },
                React.createElement("div", { className: `bubble ${m.role === "user" ? "bubble-user" : "bubble-ai"}` }, m.content))),
            loading && React.createElement("div", { className: "row-gap muted" },
                React.createElement(Ic, { name: "Loader", size: 15, spin: true }),
                "Mentor is thinking..."),
            React.createElement("div", { ref: bottomRef })),
        React.createElement("div", { className: "tutor-input-row" },
            React.createElement("input", { value: input, onChange: (e) => setInput(e.target.value), onKeyDown: (e) => e.key === "Enter" && send(), placeholder: "Ask your GPAT doubt...", className: "input flex1" }),
            React.createElement(Button, { onClick: send, disabled: loading, icon: "Send" }))));
}
/* ---------------- Analytics ---------------- */
function Analytics({ dailyLog, mockResults }) {
    const weekly = dailyLog.slice(-14);
    const totalMinutes = dailyLog.reduce((a, d) => a + d.minutes, 0);
    const totalQ = dailyLog.reduce((a, d) => a + d.questions, 0);
    const totalCorrect = dailyLog.reduce((a, d) => a + d.correct, 0);
    return (React.createElement("div", { className: "stack" },
        React.createElement("h1", { className: "h1" }, "Analytics"),
        React.createElement("div", { className: "grid-3" },
            React.createElement(Card, { className: "p-3 center-col" },
                React.createElement("div", { className: "mid-num" },
                    Math.round(totalMinutes / 60),
                    "h"),
                React.createElement("div", { className: "muted-sm" }, "Study time logged")),
            React.createElement(Card, { className: "p-3 center-col" },
                React.createElement("div", { className: "mid-num" }, totalQ),
                React.createElement("div", { className: "muted-sm" }, "Questions answered")),
            React.createElement(Card, { className: "p-3 center-col" },
                React.createElement("div", { className: "mid-num" },
                    totalQ ? Math.round(100 * totalCorrect / totalQ) : 0,
                    "%"),
                React.createElement("div", { className: "muted-sm" }, "Overall accuracy"))),
        React.createElement(Card, { className: "p-4" },
            React.createElement("h3", { className: "h3" }, "Daily Accuracy (last 14 days)"),
            weekly.length === 0 ? React.createElement("p", { className: "muted" }, "Log some practice sessions to see trends here.") : React.createElement(LineSpark, { series: [{ name: "Accuracy %", color: "#7C6BE0", values: weekly.map((d) => Math.round(100 * d.correct / Math.max(1, d.questions))) }] })),
        React.createElement(Card, { className: "p-4" },
            React.createElement("h3", { className: "h3" }, "Mock Test Trend (marks)"),
            mockResults.length === 0 ? React.createElement("p", { className: "muted" }, "Take a mock test to see your trend here.") : React.createElement(BarList, { items: mockResults.map((m, i) => ({ label: `Mock #${i + 1}`, value: m.marks })) }))));
}
/* ---------------- Settings ---------------- */
function SettingsPane({ profile, setProfile }) {
    const [name, setName] = useState(profile.name);
    const [examDate, setExamDate] = useState(profile.examDate);
    const [apiKey, setApiKey] = useState(getApiKey());
    const [saved, setSaved] = useState(false);
    function saveKey() { localStorage.setItem("gpat_api_key", apiKey.trim()); setSaved(true); setTimeout(() => setSaved(false), 1500); }
    return (React.createElement("div", { className: "stack max-md" },
        React.createElement("h1", { className: "h1" }, "Settings"),
        React.createElement(Card, { className: "p-4 stack-xs" },
            React.createElement("label", { className: "field-label" }, "Name"),
            React.createElement("input", { value: name, onChange: (e) => setName(e.target.value), className: "input" }),
            React.createElement("label", { className: "field-label mt" }, "Exam / target date"),
            React.createElement("input", { type: "date", value: examDate, onChange: (e) => setExamDate(e.target.value), className: "input" }),
            React.createElement(Button, { className: "w-full mt", onClick: () => setProfile(Object.assign(Object.assign({}, profile), { name, examDate })) }, "Save & Regenerate Roadmap")),
        React.createElement(Card, { className: "p-4 stack-xs" },
            React.createElement("h3", { className: "h3" }, "AI Features (optional)"),
            React.createElement("p", { className: "muted-sm" }, "Unlimited question generation, full topic notes, and the AI tutor need your own Anthropic API key. It's stored only on this device and never sent anywhere except Anthropic's API."),
            React.createElement("input", { type: "password", value: apiKey, onChange: (e) => setApiKey(e.target.value), placeholder: "sk-ant-...", className: "input" }),
            React.createElement(Button, { className: "w-full mt", onClick: saveKey, icon: saved ? "Check" : "Sparkles" }, saved ? "Saved" : "Save API Key"),
            React.createElement("p", { className: "hint" }, "Get a key at console.anthropic.com. Without a key, seed PYQ-derived questions and flagship topic notes still work fully offline.")),
        React.createElement(Card, { className: "p-4 muted-sm stack-xs" },
            React.createElement("p", null,
                React.createElement("strong", null, "About this app:"),
                " Seed questions come from verified GPAT papers (2010, 2011, 2012, 2025). All your data (progress, mistakes, flashcards, mock history, chat) is stored privately on this device."))));
}
ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(App, null));
