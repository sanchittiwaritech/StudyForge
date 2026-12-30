/* STUDYFORGE v1 — independent app: upload -> notes/flashcards/quiz/ask -> revision sheet.
   Default is the built-in extractor: notes, flashcards, quiz, ask and the
   revision sheet are built directly from the student's uploaded sentences —
   no AI, no key, no credits, offline. Optional AI (Pollinations free/no-key,
   or the student's own free-tier Groq / Gemini / OpenRouter key) is available
   behind the ⚙️ AI key button, grounded ONLY in retrieved chunks; when AI is
   off/unreachable the built-in outputs above are used and the UI says so.
   Roadmap (v2): accounts/sync, exam countdown + daily plan, reminders,
   shared links, focus timer. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function jload(k, fb) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } }
  function jsave(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function todayKey(d) { return (d || new Date()).toISOString().slice(0, 10); }
  function addDaysKey(n, from) { var d = from ? new Date(from + "T12:00:00") : new Date(); d.setDate(d.getDate() + n); return todayKey(d); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  var K_DOCS = "studyforge_docs_v1", K_ACTIVE = "studyforge_active_doc_v1", K_WEAK = "studyforge_weak_v1", K_CARDS = "studyforge_cards_v1", K_AI = "studyforge_ai_v1", K_POPUP = "studyforge_pf_popup_v1", K_DAYS = "studyforge_days_v1";
  var docs = jload(K_DOCS, []);
  if (!Array.isArray(docs)) docs = [];
  var activeId = jload(K_ACTIVE, null);
  var weak = jload(K_WEAK, {});
  var cards = jload(K_CARDS, []);
  if (!Array.isArray(cards)) cards = [];
  var level = "normal";
  var layout = "roomy";
  var cardIdx = 0;
  var aiSettings = jload(K_AI, { provider: "off", key: "", model: "" });
  if (!aiSettings || typeof aiSettings !== "object") aiSettings = { provider: "off", key: "", model: "" };
  if (!aiSettings.provider) aiSettings.provider = "off";
  /* Default is now built-in only (no AI, no key). A previously saved Pollinations
     default migrates to Off; Pollinations can be re-selected anytime in ⚙️ AI key. */
  if (aiSettings.provider === "pollinations" && !String(aiSettings.key || "").trim()) aiSettings.provider = "off";
  var popupShownThisSession = false;

  var STOP = {};
  ("a an the and or but if then else when where while why how what which of at by for with about into through after over between out against during without before under around among is are was were be been being have has had do does did will would shall should can could may might must i you he she it we they me him her us them my your his its our their this that these those am as to in on from up down not no so than too very just also more most other some any each few all both states acts defined called depends allows causes remains stays becomes appears takes makes shows gives using equal equals known form".split(" "))
    .forEach(function (w) { STOP[w] = 1; });

  var SUBJECTS = [
    ["Mathematics", ["integral", "derivative", "equation", "triangle", "algebra", "polynomial", "calculus", "probability", "matrix", "geometry", "trigonometry", "theorem", "fraction", "coefficient", "quadratic"]],
    ["Physics", ["velocity", "acceleration", "force", "momentum", "circuit", "voltage", "current", "energy", "wavelength", "newton", "mass", "friction", "optics", "electric", "magnetic"]],
    ["Chemistry", ["element", "compound", "molecule", "atom", "acid", "reaction", "periodic", "oxidation", "electron", "bond", "solution", "concentration", "ph scale", "valency"]],
    ["Biology", ["cell", "organism", "photosynthesis", "dna", "gene", "species", "tissue", "enzyme", "respiration", "chromosome", "ecosystem", "bacteria"]],
    ["Computer Science", ["algorithm", "variable", "function", "database", "programming", "software", "compiler", "loop", "array", "binary", "operating system", "recursion", "class diagram", "api"]],
    ["English", ["character", "poem", "narrator", "metaphor", "theme", "author", "protagonist", "verse", "grammar", "vocabulary", "essay", "literary"]],
    ["History", ["century", "empire", "revolution", "war", "king", "ancient", "colonial", "independence", "dynasty", "treaty", "civilization"]],
    ["Geography", ["latitude", "longitude", "climate", "river", "mountain", "plateau", "equator", "monsoon", "population", "resources", "continent"]],
    ["Economics", ["demand", "supply", "inflation", "market", "capital", "economy", "revenue", "profit", "consumer", "fiscal", "monetary", "gdp"]]
  ];

  var SAMPLE_TEXT = [
    "Chapter 1 Newton's Laws of Motion",
    "Force is any interaction that changes the velocity or shape of an object. Newton's first law states that an object at rest stays at rest and an object in motion stays in motion unless an external force acts on it. This property of resisting change in motion is called inertia. Inertia depends only on the mass of the object. A heavier object has greater inertia than a lighter object.",
    "Newton's second law states that the acceleration of an object is directly proportional to the net force applied and inversely proportional to its mass. The second law is expressed as F = ma, where F is the net force, m is the mass and a is the acceleration. Momentum is defined as the product of mass and velocity, p = mv. The impulse of a force is equal to the change in momentum of the object.",
    "Chapter 2 Work Energy and Power",
    "Work is done when a force causes displacement in the direction of the force. Work is defined as W = Fd cos(theta), where theta is the angle between the force and the displacement. The kinetic energy of a moving object is KE = 1/2 mv^2. Potential energy is the energy stored in an object due to its position or configuration. The law of conservation of energy states that energy can neither be created nor destroyed but can only be transformed from one form to another. Power is defined as the rate of doing work, and power P = W/t. A machine with higher power completes work in less time.",
    "Chapter 3 Friction",
    "Friction is a force that opposes relative motion between two surfaces in contact. Static friction acts when there is no relative motion between the surfaces. Kinetic friction acts when the surfaces are in relative motion. The friction force depends on the nature of the surfaces and the normal reaction between them. Friction is useful because it is friction that allows a vehicle to move and a person to walk without slipping."
  ].join("\n\n");

  /* ---------- text processing ---------- */
  function sentencesOf(text) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    var parts = clean.match(/[^.!?]+[.!?]+["')\]]*|[^.!?\n]+$/g) || [clean];
    return parts.map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 12; });
  }
  function wordsOf(text) { return String(text || "").toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []; }
  function wordFreq(sentences) {
    var f = {};
    sentences.forEach(function (s) { wordsOf(s.t).forEach(function (w) { if (!STOP[w] && w.length >= 4) f[w] = (f[w] || 0) + 1; }); });
    return f;
  }
  function isHeading(line) {
    var s = line.trim();
    if (s.length < 4 || s.length > 80) return null;
    if (/^#{1,3}\s+/.test(s)) return s.replace(/^#+\s+/, "");
    if (/^(chapter|unit|part|section|module|lecture)\s+[\dIVXL]+[\s:.\-]?.{0,55}$/i.test(s)) return s;
    if (/^\d+(\.\d+){0,2}\s+[A-Z][^.!?]{3,55}$/.test(s) && !/[.!?]$/.test(s)) return s;
    if (/^[A-Z][A-Z0-9 ,&'’-]{3,68}$/.test(s) && s.replace(/[^A-Z]/g, "").length >= 4) return s.charAt(0) + s.slice(1).toLowerCase();
    return null;
  }
  /* pages: [{page: number|null, text}] -> doc with chapters of {t,p} sentences */
  function buildDoc(title, pages, kind, sourceType, subjectOverride) {
    var chapters = [], cur = { title: "Notes", pageStart: pages.length && pages[0].page, sentences: [] };
    chapters.push(cur);
    pages.forEach(function (pg) {
      String(pg.text || "").split(/\n+/).forEach(function (raw) {
        var line = raw.trim();
        if (!line) return;
        var h = isHeading(line);
        if (h && (cur.sentences.length >= 3 || (chapters.length === 1 && cur.sentences.length === 0))) {
          if (cur.sentences.length || chapters.length > 1) { cur = { title: h, pageStart: pg.page, sentences: [] }; chapters.push(cur); }
          else { cur.title = h; cur.pageStart = pg.page; }
          return;
        }
        sentencesOf(line).forEach(function (s) { cur.sentences.push({ t: s, p: pg.page }); });
      });
    });
    chapters = chapters.filter(function (c) { return c.sentences.length; });
    var merged = [];
    chapters.forEach(function (c) {
      if (merged.length && c.sentences.length < 4) merged[merged.length - 1].sentences = merged[merged.length - 1].sentences.concat(c.sentences);
      else merged.push(c);
    });
    if (merged.length === 1 && merged[0].sentences.length > 60) {
      var all = merged[0].sentences, parts = [];
      for (var i = 0; i < all.length; i += 40) parts.push({ title: "Part " + (parts.length + 1), pageStart: all[i].p, sentences: all.slice(i, i + 40) });
      merged = parts;
    }
    var allSent = [];
    merged.forEach(function (c) { c.sentences.forEach(function (s) { allSent.push(s.t); }); });
    var full = allSent.join(" ").toLowerCase();
    var subject = subjectOverride || "General", best = 0;
    SUBJECTS.forEach(function (pair) {
      var score = 0;
      pair[1].forEach(function (k) { var idx = 0; while ((idx = full.indexOf(k, idx)) !== -1) { score++; idx += k.length; if (score > 40) break; } });
      if (score > best) { best = score; subject = pair[0]; }
    });
    var freq = wordFreq(allSent.map(function (t) { return { t: t }; }));
    var terms = Object.keys(freq).filter(function (w) { return freq[w] >= 3; }).sort(function (a, b) { return freq[b] - freq[a]; }).slice(0, 14);
    if (allSent.length > 4000) merged.forEach(function (c) { c.sentences = c.sentences.slice(0, 4000); });
    return {
      id: Date.now() + Math.floor(Math.random() * 999), title: title, kind: kind || "notes", sourceType: sourceType,
      subject: subject, chapters: merged, keyTerms: terms, words: allSent.join(" ").split(/\s+/).filter(Boolean).length,
      createdAt: todayKey()
    };
  }
  function docSentences(doc) { var out = []; doc.chapters.forEach(function (c) { c.sentences.forEach(function (s) { out.push({ t: s.t, p: s.p, chapter: c.title }); }); }); return out; }
  function docFreq(doc) { return wordFreq(docSentences(doc)); }
  function scoreSentence(s, freq, i) {
    var ws = wordsOf(s.t).filter(function (w) { return !STOP[w]; });
    if (ws.length < 4) return -1;
    var sc = 0;
    ws.forEach(function (w) { sc += Math.min(freq[w] || 0, 5); });
    sc = sc / Math.sqrt(ws.length);
    if (/[=<>]|∫|∑|√|π|Δ/.test(s.t)) sc += 2;
    if (/\b(is|are|means|defined as|refers to|called)\b/i.test(s.t)) sc += 1.5;
    if (/\d/.test(s.t)) sc += 0.5;
    if (i === 0) sc += 0.5;
    return sc;
  }
  function summarize(sentences, freq, lvl) {
    var scored = sentences.map(function (s, i) { return { s: s, sc: scoreSentence(s, freq, i), i: i }; }).filter(function (x) { return x.sc > 0; });
    var n = lvl === "beginner" ? 5 : lvl === "advanced" ? 12 : 8;
    var pool = lvl === "beginner" ? scored.filter(function (x) { return x.s.t.split(/\s+/).length <= 22; }) : scored;
    if (pool.length < n) pool = scored;
    pool.sort(function (a, b) { return b.sc - a.sc; });
    return pool.slice(0, n).sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.s; });
  }
  function cleanFormulaSide(rhs) {
    var r = String(rhs || "").replace(/\s+/g, " ").trim();
    r = r.replace(/\s+(where|which|when|while|because|so that)\b.*$/i, "").trim();
    /* Keep formula tokens (variables, numbers, symbols, functions like cos), stop at plain English words. */
    var toks = r.split(" "), kept = [];
    for (var ti = 0; ti < toks.length; ti++) {
      var tok = toks[ti];
      var isFormulaTok = /^(sin|cos|tan|log|ln|sqrt)$/i.test(tok) || /[0-9^*/()=+\-]/.test(tok) || tok.length <= 2;
      if (!isFormulaTok) break;
      kept.push(tok);
    }
    if (kept.length) r = kept.join(" ");
    r = r.replace(/(?:\s+(?:is|are|the|and|of|to|in|on|for|by|with|as|an|a|equals?|means|called))+\s*$/i, "").trim();
    return r.replace(/[\s.,;:]+$/, "").trim();
  }
  function formulasOf(sentences) {
    /* Extract clean formulas like "F = ma", "W = Fd cos(theta)", "g = 9.8 m/s^2"
       from sentences, instead of dumping whole sentences. */
    var seen = {}, out = [];
    var re = /([A-Za-z][A-Za-z0-9]{0,3}(?:\s*[+\-*/^]\s*[A-Za-z0-9()]+)*)\s*=\s*([A-Za-z0-9][A-Za-z0-9\s()+\-*/.^²³√Δπ]{0,34}?)(?=[,;]|$|\.(?:\s|$)|[\s]+[A-Za-z][A-Za-z0-9]{0,3}\s*=|\s+(?:where|which|when|while)\b)/g;
    sentences.forEach(function (s) {
      if (out.length >= 12) return;
      var t = (s && s.t) || s || "";
      var m;
      re.lastIndex = 0;
      while ((m = re.exec(String(t))) !== null) {
        var lhs = String(m[1] || "").replace(/\s+/g, " ").trim();
        var rhs = cleanFormulaSide(m[2]);
        if (!lhs || !rhs || rhs.length < 1) continue;
        var f = lhs + " = " + rhs;
        var key = f.toLowerCase();
        if (!seen[key] && f.length >= 3) { seen[key] = 1; out.push(f); }
        if (out.length >= 12) break;
      }
    });
    if (out.length) return out;
    /* Fallback: key lines with math symbols but no clean "x = ..." formula (e.g. integrals). */
    var seen2 = {}, fb = [];
    sentences.forEach(function (s) {
      var t = (s && s.t) || s || "";
      if (/[=<>≤≥]|∫|∑|√|π|Δ|²|³|→/.test(t) && t.length <= 130 && fb.length < 4 && !seen2[t]) { seen2[t] = 1; fb.push(t); }
    });
    return fb;
  }
  function formulasHtml(forms, label) {
    if (!forms.length) return "";
    return '<div class="sf-formulas"><b>' + esc(label) + '</b><ul class="sf-formula-list">' +
      forms.map(function (f) { return "<li><code>" + esc(f) + "</code></li>"; }).join("") + "</ul></div>";
  }
  function definitionsOf(sentences) {
    var out = [], seen = {};
    sentences.forEach(function (s) {
      var m = s.t.match(/^([A-Z][^.!?]{2,55}?)\s+(is|are|means|refers to)\s+(.+)$/);
      if (m && !seen[m[1].toLowerCase()] && m[1].split(/\s+/).length <= 7) {
        seen[m[1].toLowerCase()] = 1;
        out.push({ term: m[1].trim(), def: m[3].trim().slice(0, 170), sentence: s.t, chapter: s.chapter, p: s.p });
      }
    });
    return out;
  }
  function clozeCandidates(doc) {
    var all = docSentences(doc), freq = docFreq(doc), out = [];
    all.forEach(function (s) {
      var wc = s.t.split(/\s+/).length;
      if (wc < 8 || wc > 38) return;
      var term = null;
      var cap = s.t.match(/[A-Z][a-z]{3,}(?:\s+[A-Z][a-z]{3,}){0,2}/);
      if (cap && !/^(The|This|That|These|Those|When|Where|Which|What|In|An)$/.test(cap[0])) term = cap[0];
      if (!term) {
        var cands = wordsOf(s.t).filter(function (w) { return w.length >= 5 && !STOP[w] && (freq[w] || 0) >= 3; });
        if (cands.length) { cands.sort(function (a, b) { return (freq[b] || 0) - (freq[a] || 0); }); term = cands[0]; }
      }
      if (!term) return;
      var re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      if (!re.test(s.t)) return;
      out.push({ sentence: s.t, term: term, blanked: s.t.replace(re, "_____"), chapter: s.chapter, p: s.p });
    });
    return out;
  }
  function activeDoc() {
    var d = docs.filter(function (x) { return x.id === activeId; })[0];
    return d || docs[docs.length - 1] || null;
  }
  function sourceRef(doc, chapter, page) {
    return (doc ? doc.title + " · " : "") + chapter + (page ? " · p." + page : "");
  }

  /* ---------- SM-2 flashcards ---------- */
  function ensureSM2(c) {
    if (typeof c.ease !== "number") c.ease = 2.5;
    if (typeof c.interval !== "number") c.interval = c.status === "known" ? 6 : 0;
    if (typeof c.reps !== "number") c.reps = c.status === "known" ? 2 : 0;
    if (typeof c.lapses !== "number") c.lapses = 0;
    if (!c.due) c.due = addDaysKey(c.interval);
    return c;
  }
  cards.forEach(ensureSM2);
  function gradeSM2(c, q) { // q: 0=Again 3=Hard 4=Good 5=Easy
    ensureSM2(c);
    c.ease = Math.max(1.3, c.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    if (q < 3) { c.reps = 0; c.lapses++; c.interval = q === 0 ? 0 : 1; }
    else if (q === 3 && c.interval > 0) { c.reps++; c.interval = Math.max(1, Math.round(c.interval * 1.2)); }
    else if (c.reps === 0) { c.reps = 1; c.interval = 1; }
    else if (c.reps === 1) { c.reps = 2; c.interval = 6; }
    else { c.reps++; c.interval = Math.round(c.interval * c.ease); }
    c.due = addDaysKey(c.interval);
    c.status = c.interval >= 21 ? "known" : "learning";
    return c;
  }
  function isDue(c) { return ensureSM2(c).due <= todayKey(); }
  function saveCards() { jsave(K_CARDS, cards); }
  function currentCardSnapshot(idx, useBack) {
    var c = cards[idx];
    if (!c) return { tag: "No cards yet", body: "Generate cards from your notes, or add one above", isBack: false };
    var tag = (c.tag ? c.tag + " · " : "") + (isDue(c) ? "due today — tap to flip" : "due " + c.due);
    return {
      tag: useBack ? "Answer" : tag,
      body: useBack ? c.back : c.front,
      isBack: !!useBack
    };
  }
  var fsLiq = null;
  function isFlashFsOpen() {
    var m = $("flashFsModal");
    return !!(m && !m.hidden);
  }
  function activeCardEl() {
    return isFlashFsOpen() ? $("fsFlashCard") : $("flashCard");
  }
  function openFlashFullscreen(withReveal) {
    var modal = $("flashFsModal");
    if (!modal) return;
    if (!cards.length && activeDoc()) { genFlashcards(); return; }
    if (!cards.length) { status("Add or generate flashcards first to study in full screen."); scrollToUpload(); return; }
    modal.hidden = false;
    document.body.classList.add("sf-fs-open");
    if (!fsLiq && typeof window.StudyForgeLiquidCreate === "function") {
      fsLiq = window.StudyForgeLiquidCreate($("fsFlashWrap"), $("fsFlashCard"), { fontScale: 1.38, borderRadius: 24, bgVar: "--bg" });
      if (fsLiq && fsLiq.bindProvider) {
        fsLiq.bindProvider(function () {
          return {
            count: cards.length,
            index: cardIdx,
            isFlipped: $("fsFlashCard").classList.contains("flipped"),
            getSnap: currentCardSnapshot
          };
        }, function (newIdx) {
          cardIdx = newIdx;
          renderCard();
        });
      }
    }
    renderCard(withReveal !== false ? { liquid: "open" } : undefined);
    var closeBtn = $("fsCloseBtn");
    if (closeBtn) closeBtn.focus();
  }
  function closeFlashFullscreen() {
    var modal = $("flashFsModal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("sf-fs-open");
    renderCard();
    var openBtn = $("openFlashFullBtn");
    if (openBtn) openBtn.focus();
  }
  function stepCard(dir) {
    if (!cards.length) return;
    var cardEl = activeCardEl();
    var wasFlipped = cardEl && cardEl.classList.contains("flipped");
    var fromSnap = currentCardSnapshot(cardIdx, wasFlipped);
    cardIdx = (cardIdx + dir + cards.length) % cards.length;
    renderCard({ liquid: dir >= 0 ? 1 : -1, fromSnap: fromSnap });
  }
  function shuffleDeck() {
    if (!cards.length) return;
    var cardEl = activeCardEl();
    var fromSnap = currentCardSnapshot(cardIdx, cardEl && cardEl.classList.contains("flipped"));
    cards = shuffle(cards); saveCards(); cardIdx = 0;
    renderCard({ liquid: 1, fromSnap: fromSnap });
  }
  function renderCard(opts) {
    var wrap = $("flashCard");
    var fsWrap = $("fsFlashCard");
    var liq = typeof window !== "undefined" ? window.StudyForgeLiquid : null;
    var prevSnap = (opts && opts.fromSnap) || null;
    if (!cards.length) {
      $("flashFront").textContent = "Generate cards from your notes, or add one above";
      $("flashBack").textContent = "—";
      $("flashTag").textContent = "No cards yet";
      $("cardPos").textContent = "";
      $("cardCount").textContent = "";
      $("cardStats").textContent = "";
      if (wrap) wrap.classList.remove("flipped");
      if ($("fsFlashFront")) {
        $("fsFlashFront").textContent = "Generate cards from your notes, or add one first";
        $("fsFlashBack").textContent = "—";
        $("fsFlashTag").textContent = "No cards yet";
        $("fsCardPos").textContent = "";
        $("fsCardStats").textContent = "No flashcards in deck yet";
        if (fsWrap) fsWrap.classList.remove("flipped");
      }
      if (liq && liq.refreshDraggable) liq.refreshDraggable();
      if (fsLiq && fsLiq.refreshDraggable) fsLiq.refreshDraggable();
      updateStats();
      return;
    }
    if (cardIdx >= cards.length) cardIdx = cards.length - 1;
    if (cardIdx < 0) cardIdx = 0;
    var c = cards[cardIdx];
    var tagStr = (c.tag ? c.tag + " · " : "") + (isDue(c) ? "due today — tap to flip" : "due " + c.due);
    var posStr = (cardIdx + 1) + " / " + cards.length;
    var due = cards.filter(isDue).length;
    var mastered = cards.filter(function (x) { return ensureSM2(x).interval >= 21; }).length;
    var statStr = due ? due + " due today · " + mastered + " mastered (21d+) · " + cards.length + " cards total."
      : "All caught up 🎉 Nothing due today · " + mastered + " mastered · Next reviews come back on their due dates.";

    $("flashFront").textContent = c.front;
    $("flashBack").textContent = c.back;
    $("flashTag").textContent = tagStr;
    $("cardPos").textContent = posStr;
    $("cardCount").textContent = "(" + cards.length + ")";
    $("cardStats").textContent = statStr;
    if (wrap) wrap.classList.remove("flipped");

    if ($("fsFlashFront")) {
      $("fsFlashFront").textContent = c.front;
      $("fsFlashBack").textContent = c.back;
      $("fsFlashTag").textContent = tagStr;
      $("fsCardPos").textContent = posStr;
      $("fsCardStats").textContent = statStr;
      if (fsWrap) fsWrap.classList.remove("flipped");
    }

    if (liq && liq.refreshDraggable) liq.refreshDraggable();
    if (fsLiq && fsLiq.refreshDraggable) fsLiq.refreshDraggable();
    if (opts && opts.liquid) {
      var fcEl = $("flashcards");
      if (fcEl) fcEl.dataset.liquidOpened = "1";
      var nextSnap = currentCardSnapshot(cardIdx, false);
      var targetLiq = isFlashFsOpen() && fsLiq && fsLiq.active ? fsLiq : liq;
      if (targetLiq && targetLiq.active) {
        if (opts.liquid === "open") targetLiq.openReveal(nextSnap);
        else if (prevSnap) targetLiq.slideBetween(prevSnap, nextSnap, opts.liquid);
      }
    }
    updateStats();
  }
  function appendCards(newCards) {
    var fronts = {};
    cards.forEach(function (c) { fronts[c.front] = 1; });
    var added = 0;
    newCards.forEach(function (c) { if (!fronts[c.front]) { cards.push(c); added++; } });
    saveCards();
    return added;
  }
  async function genFlashcards() {
    var doc = activeDoc();
    if (!doc) { status("Upload material first, then generate flashcards from it."); scrollToUpload(); return; }
    if (aiEnabled()) {
      var fBtn = $("genFlashBtn"), fOld = fBtn ? fBtn.textContent : "";
      if (fBtn) { fBtn.disabled = true; fBtn.textContent = "✨ AI forging cards…"; }
      try {
        var aiCards = await aiMakeFlashcards(doc);
        var addedAi = appendCards(aiCards);
        if (addedAi) {
          cardIdx = cards.length - addedAi;
          openFlashFullscreen(true);
          setAiStatus("✨ Added " + addedAi + " flashcards by " + aiProviderDef().label + " from “" + doc.title + "”, grounded only in your material.");
          return;
        }
      } catch (e) {
        setAiStatus("AI flashcards failed (" + e.message + ") — built cards from your notes instead.");
      } finally {
        if (fBtn) { fBtn.disabled = false; fBtn.textContent = fOld; }
      }
    }
    var items = clozeCandidates(doc).slice(0, 30).map(function (it, i) {
      return {
        id: Date.now() + i, front: "Fill in the blank: " + it.blanked, back: it.term + " — " + it.sentence,
        tag: doc.subject, status: "learning", ease: 2.5, interval: 0, reps: 0, lapses: 0, due: todayKey()
      };
    });
    var added = appendCards(shuffle(items).slice(0, 14));
    if (added) { cardIdx = cards.length - added; }
    if (added || cards.length) openFlashFullscreen(true);
    else renderCard();
    status(added ? "🃏 Added " + added + " flashcards from “" + doc.title + "” — study them below, due today for SM-2 review."
      : "No new flashcards could be made from that material (duplicates or too little text).");
  }

  /* ---------- library / stats ---------- */
  function status(msg) { var el = $("uploadStatus"); if (el) el.textContent = msg || ""; }
  function scrollToUpload() { var t = $("upload"); if (t) t.scrollIntoView({ behavior: "smooth" }); }
  function saveDocs() {
    if (!jsave(K_DOCS, docs)) status("⚠️ Storage is full on this device — this material works now but may not reload later. Delete old documents to free space.");
    jsave(K_ACTIVE, activeId);
  }
  function weakestTopic() {
    var rows = Object.keys(weak).filter(function (k) { return weak[k].total >= 1; })
      .map(function (k) { return { t: k, r: weak[k].right, n: weak[k].total, acc: weak[k].right / weak[k].total }; })
      .sort(function (a, b) { return a.acc - b.acc || b.n - a.n; });
    return rows.length ? rows[0] : null;
  }
  function recordStudyDay() {
    var days = jload(K_DAYS, []);
    if (!Array.isArray(days)) days = [];
    var t = todayKey();
    if (days.indexOf(t) === -1) { days.push(t); days.sort(); jsave(K_DAYS, days.slice(-366)); }
    return days;
  }
  function studyStreak(days) {
    var set = {};
    (days || []).forEach(function (d) { set[d] = 1; });
    var streak = 0, d = new Date();
    if (!set[todayKey(d)]) d.setDate(d.getDate() - 1);
    while (set[todayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
    return streak;
  }
  function updateStats() {
    var pill = $("savedPill"), sd = $("statDocs"), sc = $("statChapters"), sdu = $("statDue"), sw = $("statWeak");
    if (!sd) return;
    sd.textContent = String(docs.length);
    var streakDays = studyStreak(jload(K_DAYS, []));
    sc.textContent = streakDays + (streakDays === 1 ? " day" : " days");
    sdu.textContent = String(cards.filter(isDue).length);
    var w = weakestTopic();
    sw.textContent = w ? w.t : "—";
    sw.title = w ? (w.t + " — " + w.r + "/" + w.n + " correct") : "";
    if (pill) pill.textContent = docs.length + " study set" + (docs.length === 1 ? "" : "s") + " saved";
  }
  function renderLibrary() {
    var list = $("docList");
    list.innerHTML = "";
    $("docCount").textContent = docs.length ? "(" + docs.length + ")" : "";
    if (!docs.length) { list.innerHTML = '<li class="sf-empty">No material yet — upload above, paste text, or try the sample notes.</li>'; updateStats(); return; }
    var act = activeDoc();
    docs.slice().reverse().forEach(function (d) {
      var li = document.createElement("li");
      li.className = "sf-doc";
      var body = document.createElement("div"); body.className = "sf-doc-body";
      var isActive = act && d.id === act.id;
      body.innerHTML = '<div class="sf-doc-title"></div><div class="sf-doc-meta"></div>';
      body.children[0].textContent = d.title;
      body.children[1].textContent = d.subject + " · " + (d.kind === "pastpaper" ? "Past paper" : "Notes") + " · " +
        d.chapters.length + " chapter" + (d.chapters.length === 1 ? "" : "s") + " · " + d.words.toLocaleString() + " words · " + d.createdAt;
      var use = document.createElement("button");
      use.type = "button"; use.className = "btn-small" + (isActive ? " sf-know" : "");
      use.textContent = isActive ? "Active ✓" : "Use";
      use.addEventListener("click", function () { activeId = d.id; saveDocs(); renderLibrary(); renderNotes(); status("Now using: " + d.title); });
      var del = document.createElement("button");
      del.type = "button"; del.className = "sf-doc-del"; del.setAttribute("aria-label", "Delete " + d.title);
      del.innerHTML = '<svg class="sf-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
      del.addEventListener("click", function () {
        docs = docs.filter(function (x) { return x.id !== d.id; });
        if (activeId === d.id) activeId = docs.length ? docs[docs.length - 1].id : null;
        saveDocs(); renderLibrary(); renderNotes();
      });
      li.append(body, use, del);
      list.appendChild(li);
    });
    updateStats();
  }
  function addDoc(doc) {
    docs.push(doc); activeId = doc.id; saveDocs();
    renderLibrary(); renderNotes();
  }

  /* ---------- upload / OCR / paste ---------- */
  var PDF_JS_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  var JSZIP_URL = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
  var TESSERACT_URL = "https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.0.5/tesseract.min.js";
  function loadScriptOnce(src, globalName) {
    return new Promise(function (resolve, reject) {
      if (window[globalName]) { resolve(window[globalName]); return; }
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { resolve(window[globalName]); };
      s.onerror = function () { reject(new Error("reader library could not load (internet needed once)")); };
      document.head.appendChild(s);
    });
  }
  function xmlText(xml) {
    var t = String(xml || "")
      .replace(/<\/w:p>/gi, "\n").replace(/<\/a:p>/gi, "\n")
      .replace(/<w:tab[^>]*>/gi, " ").replace(/<a:br[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ");
    t = t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    return t.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
  }
  function otsuThreshold(lums) {
    var hist = new Array(256).fill(0), i, sum = 0;
    for (i = 0; i < lums.length; i++) { hist[lums[i] | 0]++; sum += lums[i]; }
    var total = lums.length;
    if (!total) return 128;
    var sumB = 0, wB = 0, max = -1, threshold = 128;
    for (i = 0; i < 256; i++) {
      wB += hist[i];
      if (!wB) continue;
      var wF = total - wB;
      if (!wF) break;
      sumB += i * hist[i];
      var mB = sumB / wB, mF = (sum - sumB) / wF;
      var between = wB * wF * (mB - mF) * (mB - mF);
      if (between > max) { max = between; threshold = i; }
    }
    return threshold;
  }
  async function prepareImageForOcr(file) {
    /* Clean a phone photo for OCR: upscale small images, add a white border,
       grayscale + Otsu binarization so ink is crisp black on white. */
    try {
      var src = null;
      if (window.createImageBitmap) { try { src = await window.createImageBitmap(file); } catch (e) { src = null; } }
      if (!src && typeof Image !== "undefined") {
        src = await new Promise(function (res, rej) {
          var img = new Image();
          var url = URL.createObjectURL(file);
          img.onload = function () { res(img); };
          img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("image load failed")); };
          img.src = url;
        });
      }
      if (!src || !src.width || !src.height) return file;
      var scale = src.width < 1100 ? Math.min(2, 2200 / src.width) : (src.width > 2200 ? 2200 / src.width : 1);
      var pad = 24;
      var cv = document.createElement("canvas");
      cv.width = Math.round(src.width * scale) + pad * 2;
      cv.height = Math.round(src.height * scale) + pad * 2;
      var cx = cv.getContext("2d");
      if (!cx) return file;
      cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(src, pad, pad, cv.width - pad * 2, cv.height - pad * 2);
      if (src.close) { try { src.close(); } catch (e) { /* ignore */ } }
      var imgData = cx.getImageData(0, 0, cv.width, cv.height);
      var d = imgData.data, lums = new Uint8Array(cv.width * cv.height);
      for (var i = 0, p = 0; i < d.length; i += 4, p++) lums[p] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      var th = otsuThreshold(lums);
      var black = 0;
      for (var j = 0; j < lums.length; j++) if (lums[j] <= th) black++;
      var invert = black > lums.length * 0.6;
      for (var k = 0, q = 0; k < d.length; k += 4, q++) {
        var v = lums[q] > th ? 255 : 0;
        if (invert) v = 255 - v;
        d[k] = v; d[k + 1] = v; d[k + 2] = v; d[k + 3] = 255;
      }
      cx.putImageData(imgData, 0, 0);
      var blob = await new Promise(function (res) { cv.toBlob(function (b) { res(b); }, "image/png"); });
      return blob || file;
    } catch (e) { return file; }
  }
  async function ocrPhoto(file, onProgress) {
    var cleaned = await prepareImageForOcr(file);
    try {
      var worker = await window.Tesseract.createWorker("eng", 1, { logger: onProgress });
      await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
      var out = await worker.recognize(cleaned);
      await worker.terminate();
      var text = out && out.data ? out.data.text : "";
      if (text && text.trim()) return text;
    } catch (e) { /* fall through to the simple recognizer */ }
    var res = await window.Tesseract.recognize(cleaned, "eng", { logger: onProgress });
    return res && res.data ? res.data.text : "";
  }
  var pendingOcr = null;
  function showOcrReview(name, kind, text) {
    pendingOcr = { name: name, kind: kind };
    var box = $("ocrReview"), ta = $("ocrText");
    if (!box || !ta) {
      addDoc(buildDoc(name, [{ page: null, text: text }], kind, "photo (OCR)", ""));
      status("✓ OCR done for “" + name + "” — see your clean notes below 👇");
      return;
    }
    ta.value = text;
    box.hidden = false;
    status("✓ OCR finished for “" + name + "” — read the text below, fix any misread words, then press “Use this text”.");
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function hideOcrReview() {
    pendingOcr = null;
    var box = $("ocrReview");
    if (box) box.hidden = true;
  }
  async function handleFile(file) {
    var kindEl = $("docKind");
    var kind = kindEl ? kindEl.value : "notes";
    var name = file.name.replace(/\.[^.]+$/, "");
    if (file.size > 15 * 1024 * 1024) { status("“" + file.name + "” is over 15 MB — skipped. Try a smaller file, or paste the text below."); return; }
    try {
      if (/\.pdf$/i.test(file.name)) {
        status("Reading PDF: " + file.name + " …");
        try { await loadScriptOnce(PDF_JS_URL, "pdfjsLib"); }
        catch (e) { status("⚠️ PDF reader could not load — it needs internet once. Check your connection, then try again. Or paste the text below."); return; }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        var buf = await file.arrayBuffer();
        var pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        var pages = [];
        for (var p = 1; p <= pdf.numPages; p++) {
          var pg = await pdf.getPage(p);
          var tc = await pg.getTextContent();
          pages.push({ page: p, text: tc.items.map(function (it) { return it.str + (it.hasEOL ? "\n" : " "); }).join("") });
        }
        if (!pages.map(function (x) { return x.text; }).join(" ").trim()) {
          status("⚠️ No selectable text in that PDF (it is probably photos of pages). Upload a photo of the pages instead — OCR will read it — or paste the text.");
          return;
        }
        addDoc(buildDoc(name, pages, kind, "pdf", ""));
        status("✓ Added “" + name + "” — see your clean notes below 👇");
        return;
      }
      if (/\.(png|jpe?g|webp)$/i.test(file.name)) {
        status("Reading handwriting in " + file.name + " — cleaning the photo, then OCR …");
        try { await loadScriptOnce(TESSERACT_URL, "Tesseract"); }
        catch (e) { status("⚠️ Handwriting OCR could not load — it needs internet once. Check your connection, then try again. Or paste the text."); return; }
        var txt = await ocrPhoto(file, function (m) { if (m.status === "recognizing text" && m.progress) status("OCR " + Math.round(m.progress * 100) + "% …"); });
        if (!txt.trim()) { status("⚠️ OCR found almost no text there. Tips: photo straight-on (no tilt), good light with no shadow, dark pen on white paper, page filling the frame. Then try again — or type the text in the paste box below."); return; }
        showOcrReview(name, kind, txt);
        return;
      }
      if (/\.(txt|md)$/i.test(file.name)) {
        var ttxt = await file.text();
        if (!ttxt.trim()) { status("⚠️ “" + file.name + "” looks empty — nothing was added."); return; }
        addDoc(buildDoc(name, [{ page: null, text: ttxt }], kind, "text file", ""));
        status("✓ Added “" + name + "”.");
        return;
      }
      if (/\.(docx|pptx)$/i.test(file.name)) {
        status("Reading " + file.name + " …");
        try { await loadScriptOnce(JSZIP_URL, "JSZip"); }
        catch (e) { status("⚠️ Word/PowerPoint reader could not load — it needs internet once. Check your connection, then try again."); return; }
        var isSlides = /\.pptx$/i.test(file.name);
        var zip = await window.JSZip.loadAsync(await file.arrayBuffer());
        var text = "";
        if (isSlides) {
          var slideFiles = Object.keys(zip.files).filter(function (pp) { return /^ppt\/slides\/slide\d+\.xml$/i.test(pp); }).sort();
          if (!slideFiles.length) { status("⚠️ No slides found in that .pptx — try exporting it to PDF and uploading the PDF."); return; }
          var parts = [];
          for (var si = 0; si < slideFiles.length; si++) {
            var sxml = await zip.file(slideFiles[si]).async("string");
            parts.push("Slide " + (si + 1) + "\n" + xmlText(sxml));
          }
          text = parts.join("\n\n");
        } else {
          var df = zip.file("word/document.xml");
          if (!df) { status("⚠️ That .docx has no readable document text. Try Save As PDF and upload the PDF."); return; }
          text = xmlText(await df.async("string"));
        }
        if (!text.trim()) { status("⚠️ No readable text found in “" + file.name + "” — try exporting it to PDF instead."); return; }
        addDoc(buildDoc(name, [{ page: null, text: text }], kind, isSlides ? "PowerPoint slides" : "Word document", ""));
        status("✓ Added “" + name + "” — see your clean notes below 👇");
        return;
      }
      status("⚠️ “" + file.name + "” is not supported yet. Supported: PDF, PowerPoint (.pptx), Word (.docx), TXT/MD, PNG/JPG photos. For old .ppt/.doc files, please Save As the new format or export to PDF.");
    } catch (e) {
      status("⚠️ Could not read “" + file.name + "” (" + (e && e.message ? e.message : "unknown error") + ") — try another file, or paste the text below + Add material.");
    }
  }
  function handleFiles(files) {
    var chain = Promise.resolve();
    Array.prototype.forEach.call(files, function (f) { chain = chain.then(function () { return handleFile(f); }); });
    return chain;
  }

  /* ---------- notes ---------- */
  function renderNotes() {
    var doc = activeDoc();
    var emptyEl = $("notesEmpty"), contentEl = $("notesContent");
    if (!emptyEl || !contentEl) return;
    emptyEl.hidden = !!doc;
    contentEl.hidden = !doc;
    resetAnim();
    if (!doc) { updateStats(); return; }
    var freq = docFreq(doc);
    $("notesMeta").textContent = doc.title + " · " + doc.subject + " · " + doc.chapters.length + " chapters · " +
      doc.words.toLocaleString() + " words · via " + doc.sourceType + " · " + doc.createdAt;
    var html = "";
    doc.chapters.forEach(function (c) {
      var sents = c.sentences.map(function (s) { return { t: s.t, p: s.p, chapter: c.title }; });
      var sum = summarize(sents, freq, level);
      var forms = formulasOf(sents);
      html += '<div class="sf-chapter"><h4>' + esc(c.title) + (c.pageStart ? ' <span style="color:var(--muted);font-weight:400;font-size:12px">p.' + c.pageStart + "</span>" : "") + "</h4><ul>";
      sum.forEach(function (s) { html += "<li>" + esc(s.t) + "</li>"; });
      html += "</ul>";
      if (forms.length) html += formulasHtml(forms, "Formulas");
      html += "</div>";
    });
    $("chapterList").innerHTML = html;
    var terms = (doc.keyTerms || []).slice(0, 12);
    $("keyTermsList").innerHTML = terms.length
      ? terms.map(function (t) { return '<span class="sf-chip">' + esc(t) + "</span>"; }).join("")
      : '<span class="hint">No repeated key terms yet.</span>';
    updateStats();
  }

  /* ---------- quiz ---------- */
  var quiz = null;
  function recordWeak(chapter, ok) {
    var k = chapter || "General";
    weak[k] = weak[k] || { right: 0, total: 0 };
    weak[k].total++; if (ok) weak[k].right++;
    jsave(K_WEAK, weak);
    updateStats();
  }
  function renderWeak() {
    var rows = Object.keys(weak).filter(function (k) { return weak[k].total >= 2; })
      .map(function (k) { return { t: k, r: weak[k].right, n: weak[k].total, acc: weak[k].right / weak[k].total }; })
      .sort(function (a, b) { return a.acc - b.acc; }).slice(0, 6);
    var wrap = $("weakTopicsWrap");
    if (!wrap) return;
    wrap.hidden = !rows.length;
    $("weakTopicsList").innerHTML = rows.map(function (r) {
      return '<span class="sf-chip weak">' + esc(r.t) + " — " + r.r + "/" + r.n + "</span>";
    }).join("");
  }
  function buildQuiz(doc, count) {
    var items = [], defs = definitionsOf(docSentences(doc)), cloze = shuffle(clozeCandidates(doc));
    defs.forEach(function (d) {
      items.push({ type: "short", question: "What is " + d.term + "?", answer: d.def, keywords: wordsOf(d.def).filter(function (w) { return w.length >= 4 && !STOP[w]; }), explain: d.sentence, chapter: d.chapter, p: d.p });
    });
    cloze.forEach(function (c, i) {
      if (i % 3 === 2) {
        items.push({ type: "fill", question: "Fill in the blank: " + c.blanked, answer: c.term, explain: c.sentence, chapter: c.chapter, p: c.p });
      } else {
        var pool = shuffle((doc.keyTerms || []).filter(function (t) { return t.toLowerCase() !== c.term.toLowerCase(); })).slice(0, 3);
        while (pool.length < 3) pool.push(["option", "concept", "factor"][pool.length]);
        var opts = shuffle([c.term].concat(pool));
        items.push({ type: "mcq", question: "Which word correctly completes this?\n“" + c.blanked + "”", answer: c.term, options: opts, explain: c.sentence, chapter: c.chapter, p: c.p });
      }
    });
    return shuffle(items).slice(0, count);
  }
  function renderQuizQ() {
    var q = quiz.items[quiz.idx];
    $("quizProgress").textContent = "Question " + (quiz.idx + 1) + " of " + quiz.items.length + " · " +
      (q.type === "mcq" ? "MCQ" : q.type === "fill" ? "Fill in the blank" : "Short answer") + " · " + q.chapter;
    $("quizQuestion").textContent = q.question;
    $("quizFeedback").textContent = "";
    $("quizNextBtn").hidden = true;
    $("quizCheckBtn").hidden = q.type === "mcq";
    $("quizInputWrap").hidden = q.type !== "short" && q.type !== "fill";
    $("quizAnswerInput").value = "";
    var box = $("quizOptions"); box.innerHTML = "";
    if (q.type === "mcq") {
      q.options.forEach(function (opt) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "sf-quiz-opt"; b.textContent = opt;
        b.addEventListener("click", function () { answerQuiz(opt, b); });
        box.appendChild(b);
      });
    }
    $("quizScore").textContent = "Score: " + quiz.right + "/" + quiz.answered;
  }
  function answerQuiz(given, btnEl) {
    if (!quiz || quiz.locked) return;
    var q = quiz.items[quiz.idx], ok;
    if (q.type === "mcq" || q.type === "fill") ok = String(given).trim().toLowerCase() === String(q.answer).trim().toLowerCase();
    else {
      var words = wordsOf(given);
      var hit = q.keywords.filter(function (k) { return words.indexOf(k) !== -1; }).length;
      ok = q.keywords.length === 0 ? false : hit / q.keywords.length >= 0.5 || hit >= 2;
    }
    quiz.locked = true; quiz.answered++; if (ok) quiz.right++;
    recordWeak(q.chapter, ok); renderWeak();
    if (btnEl) {
      btnEl.classList.add(ok ? "correct" : "wrong");
      Array.prototype.forEach.call($("quizOptions").children, function (b) {
        b.disabled = true;
        if (b.textContent === q.answer) b.classList.add("correct");
      });
    }
    $("quizFeedback").innerHTML = (ok ? "<b style='color:var(--green)'>Correct ✓</b> " : "<b style='color:var(--red)'>Not quite.</b> ") +
      "Answer: <b>" + esc(q.answer) + "</b><br><span style='color:var(--muted)'>From your notes: “" + esc(q.explain) + "” — " + esc(sourceRef(activeDoc(), q.chapter, q.p)) + "</span>";
    $("quizCheckBtn").hidden = true;
    $("quizNextBtn").hidden = false;
    $("quizScore").textContent = "Score: " + quiz.right + "/" + quiz.answered;
  }
  async function genQuiz() {
    var doc = activeDoc();
    if (!doc) { status("Upload material first — the quiz is made only from it."); scrollToUpload(); return; }
    var count = parseInt($("quizCount").value, 10) || 10;
    var items = null;
    if (aiEnabled()) {
      var qBtn = $("genQuizBtn"), qOld = qBtn ? qBtn.textContent : "";
      if (qBtn) { qBtn.disabled = true; qBtn.textContent = "✨ AI forging quiz…"; }
      try {
        items = await aiMakeQuiz(doc, count);
        if (items && items.length) setAiStatus("✨ Quiz generated by " + aiProviderDef().label + " from “" + doc.title + "”, grounded only in your material.");
      } catch (e) {
        setAiStatus("AI quiz failed (" + e.message + ") — built the quiz from your notes instead.");
        items = null;
      } finally {
        if (qBtn) { qBtn.disabled = false; qBtn.textContent = qOld; }
      }
    }
    if (!items || !items.length) items = buildQuiz(doc, count);
    if (!items.length) { $("quizFeedback").textContent = ""; status("Not enough usable sentences in that material to build a quiz yet."); return; }
    quiz = { items: items, idx: 0, right: 0, answered: 0, locked: false };
    $("quizBox").hidden = false;
    renderQuizQ();
    $("quizBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* ---------- ask your notes ---------- */
  function chunksOf(doc) {
    var out = [];
    doc.chapters.forEach(function (c) {
      for (var i = 0; i < c.sentences.length; i += 8) {
        var slice = c.sentences.slice(i, i + 8);
        out.push({ chapter: c.title, page: slice[0].p, sentences: slice });
      }
    });
    return out;
  }
  async function askNotes(qText) {
    var log = $("chatLog");
    var me = document.createElement("div"); me.className = "sf-chat-msg me"; me.textContent = qText;
    log.appendChild(me);
    var doc = activeDoc();
    var ans = document.createElement("div"); ans.className = "sf-chat-msg";
    if (!doc) { ans.textContent = "Upload some material first — I only answer from what you upload."; log.appendChild(ans); return; }
    if (aiEnabled()) {
      var aiAns = await tryAiAnswer(doc, qText);
      if (aiAns) {
        var ap = document.createElement("span"); ap.textContent = aiAns.text;
        var asrc = document.createElement("span"); asrc.className = "sf-source";
        asrc.textContent = "Source (AI via " + aiProviderDef().label + "): " + aiAns.sources.join(" · ");
        ans.append(ap, asrc);
        log.appendChild(ans);
        log.scrollTop = log.scrollHeight;
        return;
      }
    }
    var qw = {};
    wordsOf(qText).forEach(function (w) { if (!STOP[w] && w.length >= 3) qw[w] = 1; });
    var best = null, bestScore = 0;
    chunksOf(doc).forEach(function (ch) {
      var sc = 0;
      ch.sentences.forEach(function (s) { wordsOf(s.t).forEach(function (w) { if (qw[w]) sc++; }); });
      if (sc > bestScore) { bestScore = sc; best = ch; }
    });
    if (!best || bestScore === 0) {
      ans.textContent = "That isn't in “" + doc.title + "” — I only answer from your uploaded material. Try rewording, or check the chapter titles in your notes.";
      log.appendChild(ans); return;
    }
    var ranked = best.sentences.map(function (s, i) {
      var sc = 0; wordsOf(s.t).forEach(function (w) { if (qw[w]) sc++; });
      return { s: s, sc: sc, i: i };
    }).filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 3)
      .sort(function (a, b) { return a.i - b.i; });
    var p = document.createElement("span"); p.textContent = ranked.length ? ranked.map(function (x) { return x.s.t; }).join(" ") : best.sentences[0].t;
    var src = document.createElement("span"); src.className = "sf-source";
    src.textContent = "Source: " + sourceRef(doc, best.chapter, best.page);
    ans.append(p, src);
    log.appendChild(ans);
    log.scrollTop = log.scrollHeight;
  }

  /* ---------- revision sheet ---------- */
  function topicRanking(doc) {
    var past = docs.filter(function (d) { return d.kind === "pastpaper"; });
    if (past.length) {
      var freq = {};
      past.forEach(function (d) { docSentences(d).forEach(function (s) { wordsOf(s.t).forEach(function (w) { if (!STOP[w] && w.length >= 5) freq[w] = (freq[w] || 0) + 1; }); }); });
      var top = Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a]; }).slice(0, 8);
      return { basis: "Most repeated topics in your uploaded past paper(s)", lines: top.map(function (t, i) { return (i + 1) + ". " + t + " — mentioned " + freq[t] + "×"; }) };
    }
    var rows = doc.chapters.map(function (c) {
      var w = weak[c.title];
      var acc = w && w.total ? w.right / w.total : 1;
      return { t: c.title, acc: acc, n: c.sentences.length };
    }).sort(function (a, b) { return (a.acc - b.acc) || (b.n - a.n); });
    return { basis: "Weakest quiz topics first, then biggest chapters (upload a past paper tagged 'Past paper' for exam-frequency ranking)", lines: rows.map(function (r, i) { return (i + 1) + ". " + r.t + (r.acc < 1 ? " — quiz score " + Math.round(r.acc * 100) + "%" : ""); }) };
  }
  function buildRevisionText(doc) {
    var freq = docFreq(doc), all = docSentences(doc);
    var theory = summarize(all, freq, "advanced").slice(0, 9).map(function (s) { return s.t; });
    var forms = formulasOf(all);
    var defs = definitionsOf(all).slice(0, 10);
    var rank = topicRanking(doc);
    var L = [];
    L.push("# Revision Sheet — " + doc.title);
    L.push(doc.subject + " · Generated " + todayKey() + " · From your material only");
    L.push("");
    L.push("## Key theory");
    theory.forEach(function (t) { L.push("- " + t); });
    L.push("");
    L.push("## Formulas & key lines");
    if (forms.length) forms.forEach(function (f) { L.push("- " + f); }); else L.push("- (none detected — add your own below)");
    L.push("");
    L.push("## Glossary");
    if (defs.length) defs.forEach(function (d) { L.push("- " + d.term + " — " + d.def); }); else L.push("- (none detected)");
    L.push("");
    L.push("## Topic priority");
    L.push(rank.basis + ":");
    rank.lines.forEach(function (l) { L.push(l); });
    L.push("");
    L.push("## Chapter map");
    doc.chapters.forEach(function (c, i) { L.push((i + 1) + ". " + c.title + (c.pageStart ? " (p." + c.pageStart + ")" : "")); });
    return L.join("\n");
  }
  function renderRevisionPreview() {
    var box = $("revisionPreview");
    if (!box) return;
    box.className = "sf-revision-preview " + layout;
    box.innerHTML = "";
    var editor = $("revisionEditor");
    var text = editor ? editor.value : "";
    if (!text.trim()) { box.innerHTML = '<p class="sf-empty">Your printable sheet will appear here.</p>'; return; }
    var list = null;
    text.split("\n").forEach(function (line) {
      var t = line.trim();
      if (!t) { list = null; return; }
      var el;
      if (/^#\s+/.test(t)) { el = document.createElement("h2"); el.textContent = t.replace(/^#\s+/, ""); list = null; }
      else if (/^##\s+/.test(t)) { el = document.createElement("h3"); el.textContent = t.replace(/^##\s+/, ""); list = null; }
      else if (/^-\s+/.test(t) || /^\d+[.)]\s+/.test(t)) {
        var wantTag = /^-\s+/.test(t) ? "UL" : "OL";
        if (!list || list.tagName !== wantTag) { list = document.createElement(wantTag.toLowerCase()); box.appendChild(list); }
        el = document.createElement("li"); el.textContent = t.replace(/^-\s+/, "").replace(/^\d+[.)]\s+/, "");
        list.appendChild(el); return;
      } else {
        list = null;
        el = document.createElement("p");
        el.className = "sf-rev-p";
        el.textContent = t;
      }
      box.appendChild(el);
    });
  }

  /* ---------- sample ---------- */
  function loadSample() {
    var existing = docs.filter(function (d) { return d.sourceType === "sample"; })[0];
    if (existing) {
      activeId = existing.id;
      saveDocs();
      renderLibrary();
      renderNotes();
      status("Using loaded sample: “" + existing.title + "” (" + existing.subject + ", " + existing.chapters.length + " chapters).");
      scrollToUpload();
      return;
    }
    var doc = buildDoc("Mechanics — sample notes", [{ page: 1, text: SAMPLE_TEXT }], "notes", "sample", "");
    addDoc(doc);
    status("Sample loaded: “" + doc.title + "” (" + doc.subject + ", " + doc.chapters.length + " chapters) — notes, slide deck, quiz and revision sheet now work from it.");
    scrollToUpload();
  }

  /* ---------- free AI generation (grounded, with extractive fallback) ---------- */
  var AI_PROVIDERS = {
    pollinations: { label: "Pollinations", model: "openai-fast", needsKey: false },
    groq: { label: "Groq", model: "llama-3.3-70b-versatile", needsKey: true },
    gemini: { label: "Google Gemini", model: "gemini-2.0-flash", needsKey: true },
    openrouter: { label: "OpenRouter", model: "meta-llama/llama-3.3-70b-instruct:free", needsKey: true },
    off: { label: "Off", model: "", needsKey: false }
  };
  var GROUND = "You generate study material ONLY from the provided chunks of the student's own uploaded material. Never use outside knowledge and never invent facts. If the chunks do not contain something, do not guess. Keep every claim traceable to the chunks.";
  function aiProviderDef() { return AI_PROVIDERS[aiSettings.provider] || AI_PROVIDERS.pollinations; }
  function aiEnabled() { return !!(aiSettings.provider && aiSettings.provider !== "off"); }
  function effectiveModel() { var m = String(aiSettings.model || "").trim(); return m || aiProviderDef().model; }
  function setAiStatus(msg, isError) {
    var el = typeof document !== "undefined" ? $("aiStatus") : null;
    if (el) { el.textContent = msg || ""; el.className = "hint" + (isError ? " error" : ""); }
  }
  function fetchWithTimeout(url, opts, ms) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = null, o = Object.assign({}, opts || {});
    if (ctrl) { o.signal = ctrl.signal; timer = setTimeout(function () { ctrl.abort(); }, ms || 60000); }
    return fetch(url, o).then(function (r) { if (timer) clearTimeout(timer); return r; }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  async function aiChat(system, user, jsonMode) {
    if (!aiEnabled()) throw new Error("AI is off in AI settings");
    var def = aiProviderDef();
    if (def.needsKey && !String(aiSettings.key || "").trim()) throw new Error("Tap the ⚙️ AI key button at the top and paste your free " + def.label + " key");
    var model = effectiveModel();
    var messages = [{ role: "system", content: system }, { role: "user", content: user }];
    if (aiSettings.provider === "gemini") {
      var gurl = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(String(aiSettings.key).trim());
      var gcfg = { temperature: 0.2 };
      if (jsonMode) gcfg.responseMimeType = "application/json";
      var gres = await fetchWithTimeout(gurl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: system + "\n\n" + user }] }], generationConfig: gcfg }) });
      var gdata = await gres.json().catch(function () { return {}; });
      if (!gres.ok) throw new Error(def.label + " HTTP " + gres.status + ((gdata.error && gdata.error.message) ? " — " + gdata.error.message : ""));
      var parts = (gdata.candidates && gdata.candidates[0] && gdata.candidates[0].content && gdata.candidates[0].content.parts) || [];
      var gtext = parts.map(function (p) { return p.text || ""; }).join("").trim();
      if (!gtext) throw new Error(def.label + " returned no text");
      return gtext;
    }
    if (aiSettings.provider === "pollinations") {
      // Anonymous tier rate-limits bursts (HTTP 402/429): pace calls and retry once.
      var gap = Date.now() - (aiChat._lastPoll || 0);
      if (gap < 4000) await new Promise(function (r) { setTimeout(r, 4000 - gap); });
      var lastErr = null;
      for (var attempt = 0; attempt < 2; attempt++) {
        aiChat._lastPoll = Date.now();
        try {
          var pres = await fetchWithTimeout("https://text.pollinations.ai/openai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: model, messages: messages, temperature: 0.2 }) }, 90000);
          if (pres.ok) {
            var pdata = await pres.json().catch(function () { return null; });
            var ptext = pdata && pdata.choices && pdata.choices[0] && pdata.choices[0].message ? pdata.choices[0].message.content : null;
            if (ptext && String(ptext).trim()) return String(ptext).trim();
            lastErr = new Error("Pollinations returned no text");
          } else {
            var errBody = "";
            try { errBody = (await pres.text()).slice(0, 160).replace(/\s+/g, " ").trim(); } catch (e2) { /* ignore */ }
            lastErr = new Error("Pollinations HTTP " + pres.status + (errBody ? " — " + errBody : ""));
            if (pres.status !== 402 && pres.status !== 429 && pres.status < 500) break;
          }
        } catch (e) {
          lastErr = e;
        }
        if (attempt === 0) await new Promise(function (r) { setTimeout(r, 5000); });
      }
      try {
        var combined = (system + "\n\n" + user).slice(0, 6000);
        var gurl2 = "https://text.pollinations.ai/" + encodeURIComponent(combined) + "?model=" + encodeURIComponent(model);
        var gres2 = await fetchWithTimeout(gurl2, {}, 90000);
        if (!gres2.ok) throw new Error("Pollinations HTTP " + gres2.status + " (" + (lastErr ? lastErr.message : "") + ")");
        var gtext2 = (await gres2.text()).trim();
        if (!gtext2) throw lastErr;
        return gtext2;
      } catch (e2) {
        throw lastErr || e2;
      }
    }
    var base = aiSettings.provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
    var headers = { "Content-Type": "application/json", "Authorization": "Bearer " + String(aiSettings.key).trim() };
    var body = { model: model, messages: messages, temperature: 0.2 };
    if (jsonMode) body.response_format = { type: "json_object" };
    var res = await fetchWithTimeout(base, { method: "POST", headers: headers, body: JSON.stringify(body) });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(def.label + ": " + ((data.error && data.error.message) ? data.error.message : ("HTTP " + res.status)));
    var text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : null;
    if (!text || !String(text).trim()) throw new Error(def.label + " returned no text");
    return String(text).trim();
  }
  function parseJsonLoose(text) {
    if (!text) return null;
    var t = String(text).trim().replace(/```(json)?/gi, "").trim();
    try { return JSON.parse(t); } catch (e) { /* fall through to extraction */ }
    var i1 = t.indexOf("{"), i2 = t.indexOf("[");
    var start = -1, end = -1;
    if (i1 === -1 || (i2 !== -1 && i2 < i1)) { start = i2; end = t.lastIndexOf("]"); }
    else { start = i1; end = t.lastIndexOf("}"); }
    if (start < 0 || end <= start) return null;
    try { return JSON.parse(t.slice(start, end + 1)); } catch (e) { return null; }
  }
  function scoredSentences(doc, limit) {
    var freq = docFreq(doc), all = docSentences(doc);
    return all.map(function (s, i) { return { s: s, sc: scoreSentence(s, freq, i), i: i }; })
      .filter(function (x) { return x.sc > 0; })
      .sort(function (a, b) { return b.sc - a.sc; })
      .slice(0, limit || 40)
      .sort(function (a, b) { return a.i - b.i; })
      .map(function (x) { return x.s; });
  }
  function docContext(doc, maxChars) {
    var sents = scoredSentences(doc, 60), out = [], len = 0, cap = maxChars || 6500;
    sents.forEach(function (s) {
      var line = "[" + s.chapter + (s.p ? " p." + s.p : "") + "] " + s.t;
      if (len + line.length <= cap) { out.push(line); len += line.length + 1; }
    });
    return out.join("\n");
  }
  function retrieveChunks(doc, qText, n) {
    var qw = {};
    wordsOf(qText).forEach(function (w) { if (!STOP[w] && w.length >= 3) qw[w] = 1; });
    return chunksOf(doc).map(function (ch) {
      var sc = 0;
      ch.sentences.forEach(function (s) { wordsOf(s.t).forEach(function (w) { if (qw[w]) sc++; }); });
      return { ch: ch, sc: sc };
    }).filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, n || 3).map(function (x) { return x.ch; });
  }
  async function aiCleanNotes(doc) {
    /* ONE AI request for the whole document. Free tiers (Pollinations anonymous)
       rate-limit bursts with HTTP 402, so per-chapter requests burn the allowance.
       Chapters missing from the AI reply fall back to built-in summary points. */
    var lvlInfo = {
      beginner: "Use very simple language and short sentences for a beginner. Expand abbreviations.",
      normal: "Use clear standard language suitable for exam revision.",
      advanced: "Use precise technical language and include definitions, exact formulas and derivation steps where the material gives them."
    };
    var total = doc.chapters.length;
    var perChapter = Math.max(1500, Math.floor(11000 / Math.max(1, total)));
    var ctxParts = doc.chapters.map(function (c) {
      return "=== CHAPTER: " + c.title + " ===\n" + c.sentences.map(function (s) { return s.t; }).join(" ").slice(0, perChapter);
    });
    var pointsPer = total > 6 ? 4 : total > 3 ? 5 : 8;
    var prompt = "Subject: " + doc.subject + "\nLevel: " + (lvlInfo[level] || lvlInfo.normal) +
      "\n\nMaterial by chapter:\n" + ctxParts.join("\n\n") +
      "\n\nReturn ONLY JSON: {\"chapters\":[{\"title\":\"exact chapter title\",\"points\":[\"...\",\"...\"]}]}" +
      " Include one entry per chapter above, using its exact title. Give each chapter up to " + pointsPer + " short revision points copied or closely paraphrased from that chapter's material only. Include formulas in points where present.";
    var raw = await aiChat(GROUND, prompt, true);
    var parsed = parseJsonLoose(raw);
    var list = parsed ? (parsed.chapters || (Array.isArray(parsed) ? parsed : null)) : null;
    if (!Array.isArray(list) || !list.length) {
      var lines = raw.split("\n").map(function (s) { return s.replace(/^[-*•\d.)\s]+/, "").trim(); }).filter(function (s) { return s.length >= 12; }).slice(0, 12);
      if (!lines.length) throw new Error("AI returned no usable notes");
      list = [{ title: doc.chapters[0] ? doc.chapters[0].title : "Notes", points: lines }];
    }
    function normTitle(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
    var byTitle = {};
    list.forEach(function (it) {
      if (it && it.title) byTitle[normTitle(it.title)] = (Array.isArray(it.points) ? it.points : []).map(function (p) { return String(p).trim(); }).filter(Boolean);
    });
    var freq = docFreq(doc), html = "", used = 0;
    doc.chapters.forEach(function (c, idx) {
      var points = byTitle[normTitle(c.title)] || null;
      if (!points && list.length === total && list[idx] && Array.isArray(list[idx].points)) {
        points = list[idx].points.map(function (p) { return String(p).trim(); }).filter(Boolean);
      }
      var fromAi = !!(points && points.length);
      if (!fromAi) {
        var sents = c.sentences.map(function (s) { return { t: s.t, p: s.p, chapter: c.title }; });
        points = summarize(sents, freq, level).map(function (s) { return s.t; });
      } else { used++; }
      var forms = formulasOf(c.sentences);
      html += '<div class="sf-chapter"><h4>' + esc(c.title) + (c.pageStart ? ' <span style="color:var(--muted);font-weight:400;font-size:12px">p.' + c.pageStart + "</span>" : "") + "</h4><ul>" +
        points.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>" +
        formulasHtml(forms, "Formulas") + "</div>";
    });
    if (!used) throw new Error("AI returned no usable chapter notes");
    return { html: html, used: used, total: total };
  }
  async function genAiNotes() {
    var doc = activeDoc();
    if (!doc) { status("Upload material first — AI notes are made only from it."); scrollToUpload(); return; }
    if (!aiEnabled()) {
      var offNote = $("notesAiNote");
      if (offNote) offNote.textContent = "AI is off in AI settings — showing built-in notes from your material.";
      renderNotes();
      return;
    }
    var btn = $("genAiNotesBtn"), old = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "✨ Forging AI notes…"; }
    try {
      var res = await aiCleanNotes(doc);
      $("notesEmpty").hidden = true;
      $("notesContent").hidden = false;
      $("notesMeta").textContent = doc.title + " · " + doc.subject + " · " + doc.chapters.length + " chapters · AI clean notes via " + aiProviderDef().label + " (" + effectiveModel() + "), grounded only in your uploaded material";
      $("chapterList").innerHTML = res.html;
      var note = $("notesAiNote");
      if (note) note.textContent = "✨ Notes generated by " + aiProviderDef().label + " from “" + doc.title + "” — " + res.used + " of " + res.total + " chapters by AI (1 AI request total)" + (res.used < res.total ? ", remaining chapters use built-in notes" : "") + ".";
      setAiStatus("✨ AI clean notes ready via " + aiProviderDef().label + ".");
    } catch (e) {
      var hint = /402|429/.test(e.message) ? " The free AI limit is reached right now — wait a few minutes and try again, or tap ⚙️ AI key (top) and paste a free Groq/Gemini key for more credits." : "";
      setAiStatus("AI notes failed (" + e.message + ")." + hint + " Built-in notes from your material are shown below instead.", true);
      var n2 = $("notesAiNote");
      if (n2) n2.textContent = "AI notes unavailable — built-in notes shown instead." + hint;
      renderNotes();
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = old; }
    }
  }
  async function aiMakeFlashcards(doc) {
    var prompt = "Material (each line starts with [chapter p.]):\n" + docContext(doc, 6500) +
      "\n\nReturn ONLY JSON: {\"cards\":[{\"front\":\"question or term\",\"back\":\"concise answer from the material\"}]} Create 10-12 cards covering the most important facts. Each front must be answerable from its back. No outside knowledge.";
    var raw = await aiChat(GROUND, prompt, true);
    var parsed = parseJsonLoose(raw);
    var list = parsed ? (parsed.cards || parsed) : null;
    if (!Array.isArray(list)) throw new Error("AI returned flashcards in an unreadable format");
    var out = [];
    list.forEach(function (it) {
      if (it && it.front && it.back) out.push({
        id: Date.now() + out.length * 7 + 1, front: String(it.front).trim().slice(0, 180), back: String(it.back).trim().slice(0, 280),
        tag: doc.subject, status: "learning", ease: 2.5, interval: 0, reps: 0, lapses: 0, due: todayKey()
      });
    });
    if (!out.length) throw new Error("AI returned no usable flashcards");
    return out;
  }
  async function aiMakeQuiz(doc, count) {
    var prompt = "Material (each line starts with [chapter p.]):\n" + docContext(doc, 6500) +
      "\n\nReturn ONLY JSON: {\"questions\":[{\"type\":\"mcq|fill|short\",\"question\":\"...\",\"answer\":\"...\",\"options\":[\"answer\",\"wrong\",\"wrong\",\"wrong\"],\"explanation\":\"the exact source sentence from the material\",\"chapter\":\"chapter title from the context\"}]} " +
      "Create exactly " + count + " questions mixing mcq (4 options, answer included exactly once, plausible wrong options from the material), fill (question contains _____), and short (answer is a definition or fact). Every explanation must quote its source sentence. No outside knowledge.";
    var raw = await aiChat(GROUND, prompt, true);
    var parsed = parseJsonLoose(raw);
    var list = parsed ? (parsed.questions || parsed) : null;
    if (!Array.isArray(list)) throw new Error("AI returned the quiz in an unreadable format");
    var out = [];
    list.forEach(function (q) {
      if (!q || !q.question || !q.answer) return;
      var type = q.type === "fill" || q.type === "short" ? q.type : "mcq";
      var item = {
        type: type, question: String(q.question).trim(), answer: String(q.answer).trim(),
        explain: q.explanation ? String(q.explanation).trim() : String(q.answer).trim(),
        chapter: q.chapter ? String(q.chapter).trim() : (doc.chapters[0] ? doc.chapters[0].title : "Notes"), p: null
      };
      if (type === "mcq") {
        var opts = Array.isArray(q.options) ? q.options.map(function (o) { return String(o).trim(); }).filter(Boolean) : [];
        if (opts.indexOf(item.answer) === -1) opts.push(item.answer);
        opts = opts.filter(function (o, i) { return opts.indexOf(o) === i; }).slice(0, 4);
        if (opts.length < 2) return;
        item.options = shuffle(opts);
      }
      if (type === "short") item.keywords = wordsOf(item.answer).filter(function (w) { return w.length >= 4 && !STOP[w]; });
      out.push(item);
    });
    if (!out.length) throw new Error("AI returned no usable quiz questions");
    return out.slice(0, count);
  }
  async function tryAiAnswer(doc, qText) {
    var chunks = retrieveChunks(doc, qText, 3);
    if (!chunks.length) return null;
    var ctx = chunks.map(function (ch) {
      return "--- " + ch.chapter + (ch.page ? " p." + ch.page : "") + "\n" + ch.sentences.map(function (s) { return s.t; }).join(" ");
    }).join("\n\n");
    try {
      var raw = await aiChat(GROUND, "Student question: " + qText + "\n\nChunks from the student's uploaded material:\n" + ctx +
        "\n\nAnswer in 2-4 sentences using ONLY these chunks, and mention the chapter/page you used. If the answer is not in the chunks, reply with exactly: NOT_IN_MATERIAL", false);
      var text = String(raw || "").trim().replace(/^"+|"+$/g, "").trim();
      if (!text || /NOT_IN_MATERIAL/i.test(text)) return null;
      var refs = [];
      chunks.forEach(function (ch) { var r = sourceRef(doc, ch.chapter, ch.page); if (refs.indexOf(r) === -1) refs.push(r); });
      return { text: text, sources: refs };
    } catch (e) {
      setAiStatus("AI chat failed (" + e.message + ") — answering from your notes directly.");
      return null;
    }
  }
  async function aiMakeRevisionText(doc) {
    var rank = topicRanking(doc);
    var chapterMap = doc.chapters.map(function (c, i) { return (i + 1) + ". " + c.title + (c.pageStart ? " (p." + c.pageStart + ")" : ""); }).join("\n");
    var prompt = "Document: " + doc.title + "\nSubject: " + doc.subject + "\n\nMaterial (each line starts with [chapter p.]):\n" + docContext(doc, 6500) +
      "\n\nTopic priority ranking:\n" + rank.basis + ":\n" + rank.lines.join("\n") + "\n\nChapter map:\n" + chapterMap +
      "\n\nWrite a dense one-page revision sheet in Markdown with exactly these headings: \"# Revision Sheet — " + doc.title + "\", then a line with the subject and today's date, then \"## Key theory\" (max 9 bullets), \"## Formulas & key lines\" (bullets, only formulas actually in the material), \"## Glossary\" (bullets \"term — definition\"), \"## Topic priority\" (numbered, following the ranking above), \"## Chapter map\" (numbered). Use ONLY the material and ranking above. Output only the Markdown sheet.";
    var raw = await aiChat(GROUND, prompt, false);
    var text = String(raw || "").trim().replace(/^```(?:markdown|md)?\s*/i, "").replace(/\s*```$/, "").trim();
    if (!text || text.length < 200 || text.indexOf("##") === -1) throw new Error("AI returned an unusable revision sheet");
    return text;
  }
  function saveAiSettingsFromUi() {
    var prov = $("aiProvider"), key = $("aiKey"), model = $("aiModel");
    aiSettings.provider = prov ? prov.value : "pollinations";
    aiSettings.key = key ? key.value.trim() : "";
    aiSettings.model = model ? model.value.trim() : "";
    jsave(K_AI, aiSettings);
    var s = $("aiSaved");
    if (s) s.textContent = "Saved in this browser ✓";
  }
  function refreshAiFields() {
    var def = aiProviderDef();
    var key = $("aiKey"), model = $("aiModel");
    var notesBtn = $("genAiNotesBtn");
    if (notesBtn) notesBtn.hidden = !aiEnabled();
    if (key) { key.disabled = !def.needsKey; key.placeholder = def.needsKey ? ("Paste your free " + def.label + " API key") : "Not needed for Pollinations"; }
    if (model) model.placeholder = def.model ? ("Default: " + def.model) : "No model needed";
  }
  function initAiSettings() {
    var prov = $("aiProvider"), key = $("aiKey"), model = $("aiModel");
    if (!prov) return;
    prov.value = aiSettings.provider || "pollinations";
    if (key) key.value = aiSettings.key || "";
    if (model) model.value = aiSettings.model || "";
    refreshAiFields();
    prov.addEventListener("change", function () { saveAiSettingsFromUi(); refreshAiFields(); });
    if (key) key.addEventListener("change", saveAiSettingsFromUi);
    if (model) model.addEventListener("change", saveAiSettingsFromUi);
    var testBtn = $("aiTestBtn");
    if (testBtn) testBtn.addEventListener("click", async function () {
      saveAiSettingsFromUi();
      testBtn.disabled = true; testBtn.textContent = "Testing…";
      try {
        var reply = await aiChat("You are a connection test. Reply with the single word: OK", "Say OK", false);
        setAiStatus("✓ Connected to " + aiProviderDef().label + " (" + effectiveModel() + "). Reply: " + String(reply).slice(0, 80));
      } catch (e) {
        setAiStatus("✗ " + e.message + ". Check the key/model, or switch to Pollinations (free, no key).", true);
      } finally {
        testBtn.disabled = false; testBtn.textContent = "Test connection";
      }
    });
  }

  /* ---------- ProjectForge popup (once, at the end of a study session) ---------- */
  function maybeShowPfPopup() {
    if (popupShownThisSession) return;
    var saved = jload(K_POPUP, null);
    if (saved && saved.dismissedAt) {
      var days = (Date.now() - new Date(saved.dismissedAt).getTime()) / 86400000;
      if (isFinite(days) && days < 7) return;
    }
    var pop = $("pfPopup");
    if (!pop) return;
    popupShownThisSession = true;
    pop.hidden = false;
    var close = $("pfClose");
    if (close) close.focus();
  }
  function hidePfPopup(saveDismissed) {
    var pop = $("pfPopup");
    if (pop) pop.hidden = true;
    if (saveDismissed !== false) jsave(K_POPUP, { dismissedAt: new Date().toISOString() });
  }
  function initPopup() {
    var pop = $("pfPopup");
    if (!pop) return;
    var close = $("pfClose"), keep = $("pfKeep"), visit = $("pfVisit");
    if (close) close.addEventListener("click", function () { hidePfPopup(true); });
    if (keep) keep.addEventListener("click", function () { hidePfPopup(true); });
    if (visit) visit.addEventListener("click", function () { hidePfPopup(true); });
    pop.addEventListener("click", function (e) { if (e.target === pop) hidePfPopup(true); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !pop.hidden) hidePfPopup(true); });
  }

  /* ---------- animated summary (built-in, slide-by-slide lesson film) ---------- */
  var anim = { frames: [], idx: -1, dir: 0, playing: false, timer: null, speed: 1, docId: null, level: null, musicOn: true, voiceOn: true, token: 0 };
  function setBtnLabel(btn, text) {
    if (!btn) return;
    var span = btn.querySelector(".sf-btn-label");
    if (span) span.textContent = text;
    else btn.textContent = text;
  }
  function buildAnimFrames(doc) {
    var freq = docFreq(doc), frames = [];
    doc.chapters.forEach(function (c, ci) {
      frames.push({ kind: "chapter", title: c.title, scene: ci + 1, scenes: doc.chapters.length, ref: sourceRef(doc, c.title, c.pageStart) });
      var sents = c.sentences.map(function (s) { return { t: s.t, p: s.p, chapter: c.title }; });
      var sum = summarize(sents, freq, level);
      var steps = [];
      sum.forEach(function (s) { steps.push({ kind: "point", text: s.t, ref: sourceRef(doc, c.title, s.p) }); });
      formulasOf(c.sentences).slice(0, 4).forEach(function (f) { steps.push({ kind: "formula", text: f, ref: sourceRef(doc, c.title, c.pageStart) }); });
      definitionsOf(sents).slice(0, 3).forEach(function (d) {
        steps.push({ kind: "definition", term: d.term, def: d.def, text: d.term + " — " + d.def, ref: sourceRef(doc, d.chapter, d.p) });
      });
      steps.forEach(function (st) { st.scene = ci + 1; st.scenes = doc.chapters.length; frames.push(st); });
    });
    frames.push({ kind: "end", title: doc.title, scene: doc.chapters.length, scenes: doc.chapters.length, ref: doc.title + " · " + doc.subject });
    return frames;
  }
  function animDuration(f) {
    var base = 2400;
    if (f.kind === "chapter") base = 2400;
    else if (f.kind === "formula") base = 2500;
    else if (f.kind === "definition") base = Math.min(4800, 1900 + f.text.split(/\s+/).length * 75);
    else if (f.kind === "point") base = Math.min(5200, 2000 + f.text.split(/\s+/).length * 90);
    else if (f.kind === "end") base = 2800;
    return Math.round(base / anim.speed);
  }
  function animWords(text) {
    var words = String(text).split(/\s+/).filter(Boolean).slice(0, 45);
    var delayStep = anim.speed >= 1.5 ? 24 : 42;
    return words.map(function (w, i) { return '<span class="sf-anim-word" style="animation-delay:' + (i * delayStep) + 'ms">' + esc(w) + "</span>"; }).join(" ");
  }
  function renderAnimDots(activeScene) {
    var box = $("animDots");
    if (!box) return;
    var scenes = anim.frames.length ? anim.frames[anim.frames.length - 1].scenes : 0;
    var h = "";
    for (var i = 1; i <= scenes; i++) {
      h += '<button type="button" class="sf-anim-dot' + (i === activeScene ? " active" : "") + '" data-scene="' + i + '" aria-label="Jump to scene ' + i + '"></button>';
    }
    box.innerHTML = h;
    box.querySelectorAll(".sf-anim-dot").forEach(function (dot) {
      dot.addEventListener("click", function () {
        var sc = parseInt(dot.dataset.scene, 10);
        for (var j = 0; j < anim.frames.length; j++) {
          if (anim.frames[j].scene === sc) {
            stopAnim();
            anim.dir = j >= anim.idx ? 1 : -1;
            anim.idx = j;
            renderAnimFrame();
            break;
          }
        }
      });
    });
  }
  function renderAnimFrame(instantBar) {
    var stage = $("animStage");
    if (!stage || !anim.frames.length || anim.idx < 0) return;
    var f = anim.frames[anim.idx];
    stage.setAttribute("data-kind", f.kind);
    var dirClass = anim.dir > 0 ? "dir-next" : anim.dir < 0 ? "dir-prev" : "dir-none";
    var inner = "";
    if (f.kind === "chapter") {
      inner = '<div class="sf-anim-kicker">Scene ' + f.scene + " of " + f.scenes + ' · Chapter</div><h4 class="sf-anim-chapter">' + esc(f.title) + '</h4><div class="sf-anim-rule" aria-hidden="true"></div>';
    } else if (f.kind === "formula") {
      inner = '<div class="sf-anim-kicker">Formula · Scene ' + f.scene + " of " + f.scenes + '</div><div class="sf-anim-formula"><code>' + esc(f.text) + "</code></div>";
    } else if (f.kind === "definition") {
      var defTerm = f.term || String(f.text || "").split(" — ")[0];
      var defBody = f.def || String(f.text || "").split(" — ").slice(1).join(" — ");
      inner = '<div class="sf-anim-kicker">Key definition · Scene ' + f.scene + " of " + f.scenes + '</div><div class="sf-anim-def-card"><div class="sf-anim-def-term">' + esc(defTerm) + '</div><div class="sf-anim-def-body">' + animWords(defBody) + "</div></div>";
    } else if (f.kind === "end") {
      inner = '<div class="sf-anim-kicker">Lesson deck complete</div><h4 class="sf-anim-chapter">' + esc(f.title) + '</h4><p class="sf-anim-line" style="font-size:16px;color:var(--body-text)">Ready to lock it in — practice with spaced-repetition flashcards or take the source-grounded quiz below.</p><div class="sf-end-actions"><div class="sf-magnet-wrap" data-magnet data-magnet-padding="90" data-magnet-strength="2.3" data-magnet-max="18" data-magnet-scale="1.03" data-magnet-tilt="5"><div class="sf-magnet-inner"><button type="button" class="btn-cta sf-end-open-flash">Practice flashcards</button></div></div><div class="sf-magnet-wrap" data-magnet data-magnet-padding="90" data-magnet-strength="2.3" data-magnet-max="18" data-magnet-scale="1.03" data-magnet-tilt="5"><div class="sf-magnet-inner"><a class="btn-cta ghost" href="#quiz">Take quiz</a></div></div></div>';
    } else {
      inner = '<div class="sf-anim-kicker">Concept · Scene ' + f.scene + " of " + f.scenes + '</div><p class="sf-anim-line">' + animWords(f.text) + "</p>";
    }
    stage.innerHTML = '<div class="sf-slide-shell ' + dirClass + '">' + inner + "</div>";
    var endFlashBtn = stage.querySelector(".sf-end-open-flash");
    if (endFlashBtn) endFlashBtn.addEventListener("click", function () {
      if (!cards.length && activeDoc()) genFlashcards();
      else openFlashFullscreen(true);
    });
    if (window.StudyForgeFX && window.StudyForgeFX.refreshMagnets) window.StudyForgeFX.refreshMagnets(stage);
    var bar = $("animProgress");
    if (bar) {
      if (instantBar) {
        bar.style.transition = "none";
        bar.style.width = Math.round(((anim.idx + 1) / anim.frames.length) * 100) + "%";
        void bar.offsetWidth;
        bar.style.transition = "";
      } else {
        bar.style.width = Math.round(((anim.idx + 1) / anim.frames.length) * 100) + "%";
      }
    }
    var cap = $("animCaption");
    if (cap) cap.textContent = "Source: " + f.ref;
    var pos = $("animPos");
    if (pos) pos.textContent = "Slide " + (anim.idx + 1) + " / " + anim.frames.length;
    renderAnimDots(f.scene);
  }
  function setPlayBtnState(playing) {
    var b = $("animPlayBtn");
    if (!b) return;
    setBtnLabel(b, playing ? "Pause" : "Play");
    var svg = b.querySelector("svg");
    if (svg) {
      svg.innerHTML = playing
        ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
        : '<polygon points="6 4 20 12 6 20 6 4"/>';
    }
  }
  function stopAnim() {
    anim.token++;
    anim.playing = false;
    if (anim.timer) { clearTimeout(anim.timer); anim.timer = null; }
    try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (e) { /* optional */ }
    stopAnimMusic();
    setPlayBtnState(false);
  }
  function scheduleAnim() {
    /* Speech-synced playback: when voice is on, wait at least animDuration(f) if
       speechSynthesis completes immediately or has no system voice. */
    if (anim.timer) { clearTimeout(anim.timer); anim.timer = null; }
    var f = anim.frames[anim.idx];
    if (!f || !anim.playing) return;
    var startedAt = Date.now();
    var minDur = animDuration(f);
    var spoke = false;
    if (anim.voiceOn && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined") {
      var token = ++anim.token;
      spoke = speakAnimFrame(f, function () {
        if (!anim.playing || token !== anim.token) return;
        var elapsed = Date.now() - startedAt;
        var waitMore = Math.max(0, minDur - elapsed);
        if (anim.timer) { clearTimeout(anim.timer); anim.timer = null; }
        anim.timer = setTimeout(function () {
          if (!anim.playing || token !== anim.token) return;
          advanceAnim(1);
          if (anim.playing) scheduleAnim();
        }, waitMore);
      });
      if (spoke) {
        anim.timer = setTimeout(function () {
          if (!anim.playing || token !== anim.token) return;
          try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
          advanceAnim(1);
          if (anim.playing) scheduleAnim();
        }, Math.max(minDur, speechEstimateMs(f)));
      }
    }
    if (!spoke) {
      anim.timer = setTimeout(function () {
        advanceAnim(1);
        if (anim.playing) scheduleAnim();
      }, minDur);
    }
  }
  function advanceAnim(dir, instantBar) {
    if (!anim.frames.length) return;
    anim.dir = dir >= 0 ? 1 : -1;
    anim.idx += dir;
    if (anim.idx >= anim.frames.length) anim.idx = anim.frames.length - 1;
    if (anim.idx < 0) anim.idx = 0;
    renderAnimFrame(instantBar);
    if (anim.frames[anim.idx].kind === "end") stopAnim();
  }
  function ensureAnimFrames() {
    var doc = activeDoc();
    if (!doc) return null;
    if (!anim.frames.length || anim.docId !== doc.id || anim.level !== level) {
      anim.frames = buildAnimFrames(doc);
      anim.docId = doc.id; anim.level = level; anim.idx = -1; anim.dir = 0;
    }
    return doc;
  }
  function resetAnim() {
    stopAnim();
    anim.frames = []; anim.docId = null; anim.level = null; anim.idx = -1; anim.dir = 0;
    var bar = $("animProgress"); if (bar) bar.style.width = "0%";
    var cap = $("animCaption"); if (cap) cap.textContent = "";
    var pos = $("animPos"); if (pos) pos.textContent = "";
    var dots = $("animDots"); if (dots) dots.innerHTML = "";
    var stage = $("animStage");
    if (stage) {
      stage.removeAttribute("data-kind");
      stage.innerHTML = '<div class="sf-anim-placeholder"><div class="sf-anim-icon"><svg class="sf-ico-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg></div><p>Upload material or load the sample notes, then press Play to step through your chapter slide deck with ambient music and voice narration.</p></div>';
    }
  }
  /* Animated-summary music (generated in-browser with WebAudio — no files, no keys)
     and voiceover (built-in browser speech — no AI, no key). */
  var animAudio = { ctx: null, master: null, oscs: [], chordTimer: null, chordIdx: 0 };
  var ANIM_CHORDS = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
  function stopChordOscs() {
    var ctx = animAudio.ctx;
    if (!ctx) { animAudio.oscs = []; return; }
    animAudio.oscs.forEach(function (x) {
      try { x.g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.4); x.o.stop(ctx.currentTime + 0.5); } catch (e) { /* ignore */ }
    });
    animAudio.oscs = [];
  }
  function playAnimChord() {
    var ctx = animAudio.ctx;
    if (!ctx || !animAudio.master) return;
    try {
      stopChordOscs();
      var chord = ANIM_CHORDS[animAudio.chordIdx % ANIM_CHORDS.length];
      animAudio.chordIdx++;
      chord.forEach(function (freq) {
        var o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = freq;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.9);
        o.connect(g); g.connect(animAudio.master);
        o.start();
        animAudio.oscs.push({ o: o, g: g });
      });
    } catch (e) { /* music is optional */ }
  }
  function startAnimMusic() {
    if (!anim.musicOn) return;
    try {
      if (!animAudio.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        animAudio.ctx = new AC();
        animAudio.master = animAudio.ctx.createGain();
        animAudio.master.gain.value = 0.05;
        var filt = animAudio.ctx.createBiquadFilter();
        filt.type = "lowpass"; filt.frequency.value = 900;
        animAudio.master.connect(filt); filt.connect(animAudio.ctx.destination);
      }
      var p = animAudio.ctx.resume();
      if (p && p.catch) p.catch(function () { /* ignore */ });
      if (animAudio.oscs.length) return;
      playAnimChord();
      if (!animAudio.chordTimer) animAudio.chordTimer = setInterval(playAnimChord, 3200);
    } catch (e) { /* music is optional */ }
  }
  function stopAnimMusic() {
    if (animAudio.chordTimer) { clearInterval(animAudio.chordTimer); animAudio.chordTimer = null; }
    stopChordOscs();
    try {
      if (animAudio.ctx && animAudio.ctx.suspend) {
        var p = animAudio.ctx.suspend();
        if (p && p.catch) p.catch(function () { /* ignore */ });
      }
    } catch (e) { /* ignore */ }
  }
  function formulaSpeech(t) {
    return String(t).replace(/\^2/g, " squared").replace(/\^3/g, " cubed").replace(/\^/g, " to the power ")
      .replace(/=/g, " equals ").replace(/\//g, " divided by ").replace(/\*/g, " times ")
      .replace(/θ/g, " theta ").replace(/π/g, " pi ").replace(/Δ/g, " delta ").replace(/√/g, " root ");
  }
  function speechTextOf(f) {
    if (!f) return "";
    if (f.kind === "chapter") return "Scene " + f.scene + ". " + f.title;
    if (f.kind === "formula") return "Formula. " + formulaSpeech(f.text);
    if (f.kind === "end") return "Summary complete. Now test yourself with the flashcards and quiz below.";
    return f.text || "";
  }
  function speechEstimateMs(f) {
    var words = speechTextOf(f).split(/\s+/).filter(Boolean).length || 1;
    var wpm = 155 * anim.speed;
    return Math.min(14000, Math.max(1800, Math.round(words / wpm * 60000) + 1200));
  }
  function speakAnimFrame(f, onDone) {
    if (!anim.voiceOn || !f || !("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance === "undefined") return false;
    try {
      window.speechSynthesis.cancel();
      var text = speechTextOf(f);
      if (!text) return false;
      var u = new window.SpeechSynthesisUtterance(text);
      u.rate = Math.min(1.3, Math.max(0.8, anim.speed));
      var voices = window.speechSynthesis.getVoices() || [], v = null, i;
      for (i = 0; i < voices.length && !v; i++) if (/^en/i.test(voices[i].lang) && voices[i].default) v = voices[i];
      for (i = 0; i < voices.length && !v; i++) if (/^en[-_]/i.test(voices[i].lang)) v = voices[i];
      if (v) u.voice = v;
      var done = false;
      function finish() { if (done) return; done = true; if (onDone) onDone(); }
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }
  function toggleAnimPlay() {
    var doc = ensureAnimFrames();
    if (!doc) { status("Upload material first — the animated summary is made from it."); scrollToUpload(); return; }
    if (anim.playing) { stopAnim(); return; }
    if (anim.idx < 0 || anim.idx >= anim.frames.length - 1) anim.idx = -1;
    anim.playing = true;
    setPlayBtnState(true);
    startAnimMusic();
    if (anim.idx < 0) advanceAnim(1);
    if (anim.playing) scheduleAnim();
  }

  /* ---------- confetti celebration (canvas, no library) ---------- */
  var confettiCanvas = null, confettiRaf = null;
  function launchConfetti() {
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (!confettiCanvas) {
        confettiCanvas = document.createElement("canvas");
        confettiCanvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:80";
        document.body.appendChild(confettiCanvas);
      }
      var cv = confettiCanvas, ctx = cv.getContext("2d");
      if (!ctx) return;
      cv.width = window.innerWidth; cv.height = window.innerHeight;
      var colors = ["#ff7a1a", "#ffb347", "#3dd68c", "#4da3ff", "#ff6b6b"];
      var parts = [];
      for (var i = 0; i < 110; i++) {
        parts.push({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.3, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, vy: 2 + Math.random() * 3, vx: -1.2 + Math.random() * 2.4, rot: Math.random() * Math.PI, vr: -0.08 + Math.random() * 0.16, color: colors[i % colors.length] });
      }
      var start = Date.now();
      if (confettiRaf) cancelAnimationFrame(confettiRaf);
      (function tick() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        var alive = false, elapsed = Date.now() - start;
        var alpha = elapsed > 2200 ? Math.max(0, 1 - (elapsed - 2200) / 600) : 1;
        parts.forEach(function (p) {
          p.x += p.vx; p.y += p.vy; p.rot += p.vr;
          if (p.y < cv.height + 30) alive = true;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        });
        if (alive && elapsed < 3000) confettiRaf = requestAnimationFrame(tick);
        else { ctx.clearRect(0, 0, cv.width, cv.height); confettiRaf = null; }
      })();
    } catch (e) { /* celebration is optional */ }
  }

  /* ---------- share link / export / import / listen (built-in, no account) ---------- */
  function plainTextOfDoc(doc) {
    return doc.chapters.map(function (c) {
      return c.title + "\n" + c.sentences.map(function (s) { return s.t; }).join(" ");
    }).join("\n\n");
  }
  function b64encodeUtf8(str) { return btoa(unescape(encodeURIComponent(str))); }
  function b64decodeUtf8(b64) { return decodeURIComponent(escape(atob(b64))); }
  function sharePayloadDocs() {
    return docs.slice(-3).map(function (d) {
      return { title: d.title, kind: d.kind === "pastpaper" ? "pastpaper" : "notes", subject: d.subject || "", text: plainTextOfDoc(d).slice(0, 6000) };
    });
  }
  function makeShareLink() {
    var encoded = b64encodeUtf8(JSON.stringify({ app: "studyforge-share-v1", docs: sharePayloadDocs() }));
    if (encoded.length > 28000) return null;
    return (window.location.href || "").split("#")[0] + "#s=" + encoded;
  }
  function copyTextToClipboard(text, done) {
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        document.execCommand("copy");
        ta.remove();
        done(true);
      } catch (e) { done(false); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else fallback();
  }
  function copyShareLink() {
    if (!docs.length) { status("Add material first — then you can share the study set."); scrollToUpload(); return; }
    var link = makeShareLink();
    if (!link) { status("⚠️ This study set is too large for one link. Use 📥 Export (.json) instead and send the file."); return; }
    copyTextToClipboard(link, function (ok) {
      var hint = $("shareHint");
      if (ok) {
        if (hint) hint.textContent = "✓ Share link copied — paste it to a classmate.";
        status("✓ Share link copied to clipboard — send it to a classmate; opening it adds this study set to their library.");
      } else {
        status("⚠️ Could not copy automatically — your browser blocked clipboard access. Use 📥 Export (.json) and send the file instead.");
      }
    });
  }
  function decodeSharedFromHash() {
    try {
      var hash = window.location.hash || "";
      if (hash.indexOf("#s=") !== 0) return;
      var data = JSON.parse(b64decodeUtf8(decodeURIComponent(hash.slice(3))));
      if (!data || data.app !== "studyforge-share-v1" || !Array.isArray(data.docs)) return;
      var names = [];
      data.docs.forEach(function (it) {
        if (it && it.text) {
          var doc = buildDoc(String(it.title || "Shared notes").slice(0, 80), [{ page: null, text: String(it.text) }], it.kind === "pastpaper" ? "pastpaper" : "notes", "shared link", String(it.subject || "").slice(0, 40));
          docs.push(doc); names.push(doc.title);
        }
      });
      if (names.length) {
        activeId = docs[docs.length - 1].id;
        saveDocs();
        status("🔗 Shared study set added: " + names.join(", ") + " — see your library above.");
      }
      if (window.history && window.history.replaceState) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch (e) { /* not a valid share link — ignore silently */ }
  }
  function exportStudySet() {
    if (!docs.length) { status("Nothing to export yet — add material first."); return; }
    var payload = { app: "studyforge-export-v1", exportedAt: todayKey(), docs: docs.map(function (d) { return { title: d.title, kind: d.kind, subject: d.subject, text: plainTextOfDoc(d) }; }) };
    var json = JSON.stringify(payload, null, 2);
    try {
      var blob = new Blob([json], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = "studyforge-study-set.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 4000);
    } catch (e) {
      var a2 = document.createElement("a");
      a2.href = "data:application/json;charset=utf-8," + encodeURIComponent(json);
      a2.download = "studyforge-study-set.json";
      document.body.appendChild(a2); a2.click(); a2.remove();
    }
    status("✓ Exported " + docs.length + " document(s) — send studyforge-study-set.json to a classmate or keep it as backup.");
  }
  function importStudySetFile(file) {
    if (!file) return;
    file.text().then(function (txt) {
      try {
        var data = JSON.parse(txt);
        var list = data && (data.docs || data);
        if (!Array.isArray(list)) throw new Error("expected a studyforge export file");
        var n = 0;
        list.forEach(function (it) {
          if (it && it.text) {
            addDoc(buildDoc(String(it.title || "Imported notes").slice(0, 80), [{ page: null, text: String(it.text) }], it.kind === "pastpaper" ? "pastpaper" : "notes", "imported file", String(it.subject || "").slice(0, 40)));
            n++;
          }
        });
        status(n ? "✓ Imported " + n + " document(s) — see your library above." : "⚠️ No readable documents in that file.");
      } catch (e) {
        status("⚠️ Could not import that file (" + e.message + ") — choose a 📥 Export (.json) file from STUDYFORGE.");
      }
    });
  }
  var listenOn = false;
  function pickEnVoice() {
    var voices = ("speechSynthesis" in window) ? window.speechSynthesis.getVoices() || [] : [];
    var i, v = null;
    for (i = 0; i < voices.length && !v; i++) if (/^en/i.test(voices[i].lang) && voices[i].default) v = voices[i];
    for (i = 0; i < voices.length && !v; i++) if (/^en[-_]/i.test(voices[i].lang)) v = voices[i];
    return v;
  }
  function stopListen() {
    listenOn = false;
    try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    setBtnLabel($("listenBtn"), "Listen to notes");
  }
  function toggleListen() {
    if (listenOn) { stopListen(); return; }
    var doc = activeDoc();
    if (!doc) { status("Upload material first — Listen reads your clean notes."); scrollToUpload(); return; }
    if (!("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance === "undefined") { status("⚠️ This browser has no built-in voice — try Chrome or Edge."); return; }
    var freq = docFreq(doc), lines = [];
    doc.chapters.forEach(function (c) {
      lines.push(c.title + ".");
      var sents = c.sentences.map(function (s) { return { t: s.t, p: s.p, chapter: c.title }; });
      summarize(sents, freq, level).forEach(function (s) { lines.push(s.t); });
    });
    if (!lines.length) { status("No notes to read yet — add material first."); return; }
    listenOn = true;
    setBtnLabel($("listenBtn"), "Stop listening");
    var i = 0;
    function next() {
      if (!listenOn) return;
      if (i >= lines.length) { stopListen(); return; }
      var u = new window.SpeechSynthesisUtterance(lines[i++]);
      u.rate = 1.0;
      var v = pickEnVoice();
      if (v) u.voice = v;
      u.onend = next; u.onerror = next;
      window.speechSynthesis.speak(u);
    }
    next();
  }

  /* ---------- init ---------- */
  function init() {
    if (!document.getElementById("dropZone")) return;
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
    initAiSettings();
    recordStudyDay();
    var aiToggle = $("aiToggleBtn");
    if (aiToggle) aiToggle.addEventListener("click", function () {
      var panel = $("aiSettings");
      if (!panel) return;
      panel.hidden = !panel.hidden;
      if (!panel.hidden) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    initPopup();
    var dz = $("dropZone"), fi = $("fileInput");
    function openFilePicker() {
      try { if (typeof fi.showPicker === "function") { fi.showPicker(); return; } } catch (e) { /* fall through to click() */ }
      fi.click();
    }
    dz.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("button")) return;
      openFilePicker();
    });
    var chooseBtn = $("chooseFilesBtn");
    if (chooseBtn) chooseBtn.addEventListener("click", function (e) { e.stopPropagation(); openFilePicker(); });
    fi.addEventListener("change", function () { handleFiles(fi.files); fi.value = ""; });
    ["dragenter", "dragover"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("drag"); }); });
    ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("drag"); }); });
    dz.addEventListener("drop", function (e) { if (e.dataTransfer) handleFiles(e.dataTransfer.files); });

    var sampleBtn = $("sampleBtn");
    if (sampleBtn) sampleBtn.addEventListener("click", loadSample);

    var ocrUseBtn = $("ocrUseBtn");
    if (ocrUseBtn) ocrUseBtn.addEventListener("click", function () {
      var text = $("ocrText") ? $("ocrText").value.trim() : "";
      if (!pendingOcr) return;
      if (!text) { status("⚠️ That OCR text is empty — type the words yourself in the box, or press Cancel."); return; }
      var nm = pendingOcr.name, kd = pendingOcr.kind;
      hideOcrReview();
      addDoc(buildDoc(nm, [{ page: null, text: text }], kd, "photo (OCR) — checked by you", ""));
      status("✓ Added “" + nm + "” from your photo — see your clean notes below 👇");
    });
    var ocrCancelBtn = $("ocrCancelBtn");
    if (ocrCancelBtn) ocrCancelBtn.addEventListener("click", function () {
      hideOcrReview();
      status("OCR text discarded — nothing was added. You can upload the photo again or paste the text below.");
    });

    $("pasteForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var txt = $("pasteText").value.trim();
      if (!txt) return;
      var title = $("pasteTitle").value.trim() || "Pasted notes — " + todayKey();
      var subj = $("pasteSubject").value.trim();
      addDoc(buildDoc(title, [{ page: null, text: txt }], $("docKind").value, "pasted text", subj || ""));
      $("pasteText").value = ""; $("pasteTitle").value = "";
      status("Added “" + title + "” — subject, chapters and notes detected below 👇");
    });

    document.querySelectorAll(".sf-level-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        level = b.dataset.level;
        document.querySelectorAll(".sf-level-btn").forEach(function (x) { x.classList.toggle("active", x === b); });
        renderNotes();
      });
    });
    $("genFlashBtn").addEventListener("click", genFlashcards);
    var genFlashBtn2 = $("genFlashBtn2");
    if (genFlashBtn2) genFlashBtn2.addEventListener("click", genFlashcards);
    var shareBtn = $("shareBtn");
    if (shareBtn) shareBtn.addEventListener("click", copyShareLink);
    var exportBtn = $("exportBtn");
    if (exportBtn) exportBtn.addEventListener("click", exportStudySet);
    var importBtn = $("importBtn"), importFile = $("importFile");
    if (importBtn && importFile) importBtn.addEventListener("click", function () { importFile.click(); });
    if (importFile) importFile.addEventListener("change", function () {
      var f = importFile.files && importFile.files[0];
      importFile.value = "";
      importStudySetFile(f);
    });
    var listenBtn = $("listenBtn");
    if (listenBtn) listenBtn.addEventListener("click", toggleListen);
    var aiNotesBtn = $("genAiNotesBtn");
    if (aiNotesBtn) aiNotesBtn.addEventListener("click", genAiNotes);

    var animPlayBtn = $("animPlayBtn");
    if (animPlayBtn) animPlayBtn.addEventListener("click", toggleAnimPlay);
    var animRestartBtn = $("animRestartBtn");
    if (animRestartBtn) animRestartBtn.addEventListener("click", function () {
      if (!ensureAnimFrames()) { status("Upload material first — the animated summary is made from it."); scrollToUpload(); return; }
      stopAnim(); anim.idx = -1; advanceAnim(1, true);
    });
    var animProgressWrap = $("animProgressWrap");
    if (animProgressWrap) animProgressWrap.addEventListener("click", function (e) {
      if (!ensureAnimFrames() || !anim.frames.length) return;
      var rect = animProgressWrap.getBoundingClientRect();
      var ratio = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / Math.max(1, rect.width)));
      var target = Math.floor(ratio * anim.frames.length);
      stopAnim();
      anim.dir = target >= anim.idx ? 1 : -1;
      anim.idx = target;
      renderAnimFrame(true);
    });
    var animNextBtn = $("animNextBtn");
    if (animNextBtn) animNextBtn.addEventListener("click", function () {
      if (!ensureAnimFrames()) { status("Upload material first — the animated summary is made from it."); scrollToUpload(); return; }
      stopAnim(); advanceAnim(1);
    });
    var animPrevBtn = $("animPrevBtn");
    if (animPrevBtn) animPrevBtn.addEventListener("click", function () {
      if (!ensureAnimFrames()) { status("Upload material first — the animated summary is made from it."); scrollToUpload(); return; }
      stopAnim(); if (anim.idx > 0) advanceAnim(-1);
    });
    document.querySelectorAll(".sf-anim-speed-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        anim.speed = parseFloat(b.dataset.speed) || 1;
        document.querySelectorAll(".sf-anim-speed-btn").forEach(function (x) { x.classList.toggle("active", x === b); });
        if (anim.playing) scheduleAnim();
      });
    });
    var animMusicBtn = $("animMusicBtn");
    if (animMusicBtn) animMusicBtn.addEventListener("click", function () {
      anim.musicOn = !anim.musicOn;
      setBtnLabel(animMusicBtn, anim.musicOn ? "Music on" : "Music off");
      animMusicBtn.setAttribute("aria-pressed", String(anim.musicOn));
      if (anim.musicOn && anim.playing) startAnimMusic();
      if (!anim.musicOn) stopAnimMusic();
    });
    var animVoiceBtn = $("animVoiceBtn");
    if (animVoiceBtn) animVoiceBtn.addEventListener("click", function () {
      anim.voiceOn = !anim.voiceOn;
      setBtnLabel(animVoiceBtn, anim.voiceOn ? "Voice on" : "Voice off");
      animVoiceBtn.setAttribute("aria-pressed", String(anim.voiceOn));
      if (!anim.voiceOn) { try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
    });

    if (window.StudyForgeLiquid && window.StudyForgeLiquid.bindProvider) {
      window.StudyForgeLiquid.bindProvider(function () {
        return {
          count: cards.length,
          index: cardIdx,
          isFlipped: $("flashCard").classList.contains("flipped"),
          getSnap: currentCardSnapshot
        };
      }, function (newIdx) {
        cardIdx = newIdx;
        renderCard();
      });
    }
    var openFlashFullBtn = $("openFlashFullBtn");
    if (openFlashFullBtn) openFlashFullBtn.addEventListener("click", function () { openFlashFullscreen(true); });
    var fsCloseBtn = $("fsCloseBtn");
    if (fsCloseBtn) fsCloseBtn.addEventListener("click", closeFlashFullscreen);
    var fsOverlay = $("flashFsModal");
    if (fsOverlay) fsOverlay.addEventListener("click", function (e) { if (e.target === fsOverlay) closeFlashFullscreen(); });
    var fsPrevBtn = $("fsPrevBtn");
    if (fsPrevBtn) fsPrevBtn.addEventListener("click", function () { stepCard(-1); });
    var fsNextBtn = $("fsNextBtn");
    if (fsNextBtn) fsNextBtn.addEventListener("click", function () { stepCard(1); });
    var fsShuffleBtn = $("fsShuffleBtn");
    if (fsShuffleBtn) fsShuffleBtn.addEventListener("click", shuffleDeck);
    var fsFlashCard = $("fsFlashCard");
    if (fsFlashCard) fsFlashCard.addEventListener("click", function () {
      if (fsLiq && fsLiq.shouldIgnoreClick && fsLiq.shouldIgnoreClick()) return;
      fsFlashCard.classList.toggle("flipped");
    });
    document.querySelectorAll("[data-fs-grade]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!cards.length) return;
        var c = cards[cardIdx];
        gradeSM2(c, parseInt(b.dataset.fsGrade, 10));
        advanceAfterGrade(c);
      });
    });

    $("cardForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var front = $("cardFront").value.trim(), back = $("cardBack").value.trim();
      if (!front || !back) return;
      cards.push({ id: Date.now(), front: front, back: back, tag: $("cardTag").value.trim(), status: "learning", ease: 2.5, interval: 0, reps: 0, lapses: 0, due: todayKey() });
      saveCards();
      cardIdx = cards.length - 1;
      $("cardFront").value = ""; $("cardBack").value = ""; $("cardTag").value = "";
      renderCard({ liquid: "open" });
    });
    $("flashCard").addEventListener("click", function () {
      if (window.StudyForgeLiquid && window.StudyForgeLiquid.shouldIgnoreClick && window.StudyForgeLiquid.shouldIgnoreClick()) return;
      $("flashCard").classList.toggle("flipped");
    });
    $("prevCard").addEventListener("click", function () { stepCard(-1); });
    $("nextCard").addEventListener("click", function () { stepCard(1); });
    $("shuffleCards").addEventListener("click", shuffleDeck);
    $("deleteCard").addEventListener("click", function () {
      if (!cards.length) return;
      cards.splice(cardIdx, 1);
      if (cardIdx >= cards.length) cardIdx = Math.max(0, cards.length - 1);
      saveCards(); renderCard();
    });
    function advanceAfterGrade(c) {
      saveCards();
      if (c.interval >= 21) launchConfetti();
      var cardEl = activeCardEl();
      var fromSnap = currentCardSnapshot(cardIdx, cardEl && cardEl.classList.contains("flipped"));
      var moved = false;
      if (isDue(c)) {
        var next = -1;
        for (var step = 1; step <= cards.length; step++) {
          var i = (cardIdx + step) % cards.length;
          if (cards[i].id !== c.id && isDue(cards[i])) { next = i; break; }
        }
        if (next >= 0) { cardIdx = next; moved = true; }
      }
      renderCard(moved ? { liquid: 1, fromSnap: fromSnap } : undefined);
    }
    document.querySelectorAll("[data-grade]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!cards.length) return;
        var c = cards[cardIdx];
        gradeSM2(c, parseInt(b.dataset.grade, 10));
        advanceAfterGrade(c);
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && isFlashFsOpen()) {
        e.preventDefault();
        closeFlashFullscreen();
        return;
      }
      var tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!cards.length) return;
      if (e.code === "Space") {
        if ((tag === "BUTTON" || tag === "A") && !isFlashFsOpen()) return;
        e.preventDefault();
        activeCardEl().classList.toggle("flipped");
      } else if (e.key === "ArrowRight") {
        stepCard(1);
      } else if (e.key === "ArrowLeft") {
        stepCard(-1);
      } else if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        var grades = [0, 3, 4, 5];
        var c2 = cards[cardIdx];
        gradeSM2(c2, grades[parseInt(e.key, 10) - 1]);
        advanceAfterGrade(c2);
      }
    });

    $("genQuizBtn").addEventListener("click", genQuiz);
    $("quizCheckBtn").addEventListener("click", function () {
      if (!quiz || quiz.locked) return;
      answerQuiz($("quizAnswerInput").value, null);
    });
    $("quizAnswerInput").addEventListener("keydown", function (e) { if (e.key === "Enter") $("quizCheckBtn").click(); });
    $("quizNextBtn").addEventListener("click", function () {
      quiz.idx++; quiz.locked = false;
      if (quiz.idx >= quiz.items.length) {
        $("quizProgress").textContent = "Quiz finished 🎉";
        $("quizQuestion").textContent = "You scored " + quiz.right + " / " + quiz.items.length + ". Weak topics below are feeding your revision sheet ranking.";
        $("quizOptions").innerHTML = ""; $("quizInputWrap").hidden = true;
        $("quizCheckBtn").hidden = true; $("quizNextBtn").hidden = true;
        $("quizScore").textContent = "";
        renderWeak();
        if (quiz.items.length && quiz.right / quiz.items.length >= 0.7) launchConfetti();
        maybeShowPfPopup();
        return;
      }
      renderQuizQ();
    });

    $("askForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var q = $("askInput").value.trim();
      if (!q) return;
      $("askInput").value = "";
      askNotes(q);
    });

    $("genRevisionBtn").addEventListener("click", async function () {
      var doc = activeDoc();
      if (!doc) { status("Upload material first — the revision sheet is made only from it."); scrollToUpload(); return; }
      var rBtn = $("genRevisionBtn"), rOld = rBtn ? rBtn.textContent : "";
      if (rBtn) { rBtn.disabled = true; rBtn.textContent = "✨ AI forging sheet…"; }
      try {
        var text = null;
        if (aiEnabled()) {
          try {
            text = await aiMakeRevisionText(doc);
            setAiStatus("✨ Revision sheet generated by " + aiProviderDef().label + " from “" + doc.title + "”, grounded only in your material.");
          } catch (e) {
            setAiStatus("AI revision sheet failed (" + e.message + ") — built the sheet from your material instead.", true);
          }
        }
        $("revisionEditor").value = text || buildRevisionText(doc);
        renderRevisionPreview();
        status("Revision sheet generated from “" + doc.title + "” — edit the text if you like, then print.");
      } finally {
        if (rBtn) { rBtn.disabled = false; rBtn.textContent = rOld; }
      }
    });
    document.querySelectorAll(".sf-layout-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        layout = b.dataset.layout;
        document.querySelectorAll(".sf-layout-btn").forEach(function (x) { x.classList.toggle("active", x === b); });
        renderRevisionPreview();
      });
    });
    $("revisionEditor").addEventListener("input", renderRevisionPreview);
    $("printRevisionBtn").addEventListener("click", function () {
      if (!$("revisionEditor").value.trim()) {
        $("genRevisionBtn").click();
        status("Revision sheet is being forged with AI — press Print again once it appears.");
        return;
      }
      renderRevisionPreview();
      setTimeout(function () { window.print(); }, 60);
    });

    decodeSharedFromHash();
    renderLibrary();
    renderNotes();
    renderCard();
    renderWeak();
    renderRevisionPreview();
    if (window.StudyForgeLiquid && window.StudyForgeLiquid.active && "IntersectionObserver" in window) {
      var fcSec = $("flashcards");
      if (fcSec) {
        var fcObs = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              fcObs.disconnect();
              if (cards.length && !fcSec.dataset.liquidOpened) {
                fcSec.dataset.liquidOpened = "1";
                window.StudyForgeLiquid.openReveal(currentCardSnapshot(cardIdx, false));
              }
            }
          });
        }, { threshold: 0.35 });
        fcObs.observe(fcSec);
      }
    }
  }

  /* Test hook (used by the headless check; harmless in the browser) */
  var api = {
    buildDoc: buildDoc, docSentences: docSentences, summarize: summarize, docFreq: docFreq,
    formulasOf: formulasOf, definitionsOf: definitionsOf, clozeCandidates: clozeCandidates,
    buildQuiz: buildQuiz, buildRevisionText: buildRevisionText, gradeSM2: gradeSM2, ensureSM2: ensureSM2,
    aiChat: aiChat, parseJsonLoose: parseJsonLoose, docContext: docContext, retrieveChunks: retrieveChunks,
    aiMakeQuiz: aiMakeQuiz, aiMakeFlashcards: aiMakeFlashcards, aiCleanNotes: aiCleanNotes, formulasHtml: formulasHtml,
    buildAnimFrames: buildAnimFrames, launchConfetti: launchConfetti, studyStreak: studyStreak, recordStudyDay: recordStudyDay,
    otsuThreshold: otsuThreshold, prepareImageForOcr: prepareImageForOcr, ocrPhoto: ocrPhoto,
    SAMPLE_TEXT: SAMPLE_TEXT
  };
  if (typeof window !== "undefined") window.StudyForge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();
