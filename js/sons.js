/* Sons et musique, entièrement générés en code (Web Audio) : aucun fichier audio.
   Sons.jouer(nom, o)  — un bruitage (coup, parade, pièces…)
   Sons.musique(mode)  — "calme" | "combat" | "boss" | null ; appelé à chaque image, n'agit qu'au changement
   Sons.reglages       — { sons, musique } (localStorage « quete-sons »)
   iOS : le contexte audio ne démarre qu'après un premier toucher (Sons.debloquer, branché ici). */
(() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const reglages = { sons: true, musique: true };
  try { Object.assign(reglages, JSON.parse(localStorage.getItem("quete-sons") || "{}")); } catch (e) {}
  const garder = () => { try { localStorage.setItem("quete-sons", JSON.stringify(reglages)); } catch (e) {} };

  let ctx = null, maitre, bus, busMus, salle, bruit;
  const VOL_SONS = 0.75, VOL_MUS = 0.6;

  function creer() {
    if (ctx || !AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    maitre = ctx.createDynamicsCompressor();          // rien ne sature, même quand tout frappe en même temps
    maitre.threshold.value = -14; maitre.ratio.value = 4; maitre.attack.value = 0.004; maitre.release.value = 0.2;
    maitre.connect(ctx.destination);
    bus = ctx.createGain(); bus.gain.value = reglages.sons ? VOL_SONS : 0; bus.connect(maitre);
    busMus = ctx.createGain(); busMus.gain.value = reglages.musique ? VOL_MUS : 0; busMus.connect(maitre);
    // réverbération : une « salle » de pierre (réponse impulsionnelle de bruit qui s'éteint)
    salle = ctx.createConvolver();
    const n = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    salle.buffer = ir;
    const retour = ctx.createGain(); retour.gain.value = 0.55;
    salle.connect(retour); retour.connect(maitre);
    // bruit blanc réutilisé par tous les « souffles »
    bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const b = bruit.getChannelData(0);
    for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
  }
  function debloquer() {
    creer();
    if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
  }
  for (const ev of ["touchstart", "touchend", "mousedown", "keydown"]) addEventListener(ev, debloquer, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
  });
  const pret = () => ctx && ctx.state === "running";

  // ------------------------------------------------------------ briques
  const f = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  // enveloppe : monte en `a` s, puis s'éteint (exponentielle) en `d` s
  function env(g, t, pic, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(pic, t + a);
    g.gain.setTargetAtTime(0.0001, t + a, d / 4);
  }
  function sortie(dest, pan, rev) {
    let n = dest;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(dest); n = p; }
    if (rev) { const s = ctx.createGain(); s.gain.value = rev; s.connect(salle); const g = ctx.createGain(); g.connect(n); g.connect(s); return g; }
    return n;
  }
  // un son tonal (oscillateur) avec glissando f0 → f1
  function ton(o) {
    const t = o.t ?? ctx.currentTime, d = o.d || 0.2;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glisse || d));
    if (o.detune) osc.detune.value = o.detune;
    env(g, t, o.v ?? 0.3, o.a ?? 0.005, d);
    let n = g;
    if (o.lp) { const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.setValueAtTime(o.lp, t); if (o.lp1) fl.frequency.exponentialRampToValueAtTime(o.lp1, t + d); fl.Q.value = o.q || 0.7; g.connect(fl); n = fl; }
    n.connect(sortie(o.dest || bus, o.pan, o.rev));
    osc.connect(g);
    osc.start(t); osc.stop(t + (o.a ?? 0.005) + d * 1.6 + 0.05);
  }
  // un souffle (bruit filtré) : coups d'épée, poussière, impacts
  function souffle(o) {
    const t = o.t ?? ctx.currentTime, d = o.d || 0.2;
    const s = ctx.createBufferSource(); s.buffer = bruit;
    s.playbackRate.value = o.vitesse || 1;
    const fl = ctx.createBiquadFilter(); fl.type = o.filtre || "bandpass"; fl.Q.value = o.q ?? 1;
    fl.frequency.setValueAtTime(o.f0, t);
    if (o.f1) fl.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glisse || d));
    const g = ctx.createGain();
    env(g, t, o.v ?? 0.3, o.a ?? 0.01, d);
    s.connect(fl); fl.connect(g); g.connect(sortie(o.dest || bus, o.pan, o.rev));
    s.start(t, Math.random() * 0.5); s.stop(t + (o.a ?? 0.01) + d * 1.6 + 0.05);
  }
  // métal qui sonne : partiels inharmoniques (cloche, lame qui s'entrechoque)
  function metal(t, base, v, d, rev) {
    [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.9, 0.16]].forEach(([r, k], i) =>
      ton({ t, f0: base * r, d: d * (1 - i * 0.18), v: v * k, a: 0.002, rev, pan: (i % 2 ? 0.15 : -0.15) }));
  }

  // ------------------------------------------------------------ bruitages
  const derniers = {};
  const SONS = {
    // le geste : un « fouit » qui monte, plus grave et plus long pour les armes lourdes
    coup(o) {
      const fo = o.forme || "epee", fin = o.step === 3, t = ctx.currentTime;
      const P = {
        epee: [700, 2600, 0.15, 0.55], hache: [380, 1300, 0.21, 0.6],
        lance: [1300, 3200, 0.11, 0.5], marteau: [220, 800, 0.27, 0.7],
      }[fo] || [700, 2600, 0.15, 0.55];
      souffle({ t, f0: P[0], f1: P[1], d: P[2] * (fin ? 1.3 : 1), v: P[3] * (fin ? 1.25 : 1), q: 1.4, a: 0.03, pan: (Math.random() - 0.5) * 0.3 });
      if (fin) souffle({ t: t + 0.04, f0: P[0] * 0.7, f1: P[1] * 0.8, d: P[2], v: P[3] * 0.5, q: 1.2, a: 0.03 });
    },
    // l'impact sur un ennemi
    touche(o) {
      const t = ctx.currentTime, k = o.fort ? 1.35 : 1;
      if (o.glisse) {                                        // l'arme ricoche : mauvais choix d'arme
        metal(t, 1900, 0.16, 0.22, 0.15);
        souffle({ t, f0: 5000, d: 0.05, v: 0.15, filtre: "highpass" });
        return;
      }
      const lourd = o.forme === "marteau" || o.forme === "hache";
      if (o.dessin === "slime") {                            // floc
        ton({ t, f0: 420, f1: 110, d: 0.16, v: 0.32 * k, type: "sine" });
        souffle({ t, f0: 900, f1: 300, d: 0.12, v: 0.22 * k, filtre: "lowpass" });
      } else {                                               // bom sourd + claquement de la lame
        ton({ t, f0: lourd ? 120 : 170, f1: 48, d: lourd ? 0.2 : 0.13, v: 0.5 * k, type: "sine" });
        souffle({ t, f0: lourd ? 1500 : 2600, f1: 500, d: 0.07, v: 0.32 * k, filtre: "lowpass" });
        if (!lourd) souffle({ t, f0: 6000, d: 0.03, v: 0.12, filtre: "highpass" });
      }
      if (o.contre || o.efficace) metal(t + 0.01, o.contre ? 980 : 1300, o.contre ? 0.13 : 0.08, 0.35, 0.3);
    },
    // parade réussie : grand « klang » qui résonne
    parade() {
      const t = ctx.currentTime;
      metal(t, 740, 0.26, 0.9, 0.45);
      metal(t + 0.005, 1110, 0.13, 0.6, 0.3);
      ton({ t, f0: 160, f1: 60, d: 0.18, v: 0.45 });
      souffle({ t, f0: 7000, d: 0.08, v: 0.22, filtre: "highpass" });
    },
    // coup de bouclier : bois qui cogne
    bouclier() {
      const t = ctx.currentTime;
      souffle({ t, f0: 500, f1: 1200, d: 0.1, v: 0.18, q: 0.8, a: 0.02 });
      ton({ t: t + 0.05, f0: 130, f1: 70, d: 0.12, v: 0.32 });
      souffle({ t: t + 0.05, f0: 700, d: 0.06, v: 0.2, filtre: "lowpass" });
    },
    // charge pleine : petit tintement qui brille
    pret() {
      const t = ctx.currentTime;
      ton({ t, f0: f(88), d: 0.5, v: 0.09, rev: 0.4 });
      ton({ t: t + 0.07, f0: f(95), d: 0.6, v: 0.07, rev: 0.4 });
    },
    // tourbillon : deux tours de lame
    tourbillon(o) {
      const t = ctx.currentTime, k = o && o.fort ? 1.2 : 1;
      souffle({ t, f0: 500, f1: 2400, d: 0.2, v: 0.24 * k, q: 1.3, a: 0.05, pan: -0.4 });
      souffle({ t: t + 0.18, f0: 600, f1: 2800, d: 0.22, v: 0.26 * k, q: 1.3, a: 0.05, pan: 0.4 });
      if (o && o.fort) ton({ t, f0: 90, f1: 45, d: 0.3, v: 0.4 });
    },
    // roulade : frottement de tissu et de terre, puis on retombe
    roulade() {
      const t = ctx.currentTime;
      souffle({ t, f0: 900, f1: 400, d: 0.22, v: 0.2, filtre: "lowpass", a: 0.03 });
      ton({ t: t + 0.22, f0: 110, f1: 60, d: 0.08, v: 0.22 });
    },
    ruee() { souffle({ t: ctx.currentTime, f0: 400, f1: 1800, d: 0.25, v: 0.5, q: 0.9, a: 0.02 }); },
    // une bête esquive
    esquive() { souffle({ t: ctx.currentTime, f0: 1800, f1: 700, d: 0.12, v: 0.3, q: 1.5 }); },
    // une bête se prépare à bondir (le signal pour parer)
    grogne(o) {
      const t = ctx.currentTime;
      if (o && o.dessin === "slime") { ton({ t, f0: 180, f1: 420, d: 0.18, v: 0.16, glisse: 0.16 }); return; }
      const g = o && o.boss ? 0.7 : 1;
      ton({ t, f0: 95 * g, f1: 75 * g, d: 0.32, v: 0.2, type: "sawtooth", lp: 420, a: 0.04 });
      ton({ t, f0: 142 * g, f1: 110 * g, d: 0.3, v: 0.1, type: "sawtooth", lp: 500, a: 0.04 });
    },
    // un boss enrage
    rage() {
      const t = ctx.currentTime;
      ton({ t, f0: 70, f1: 50, d: 0.7, v: 0.3, type: "sawtooth", lp: 380, a: 0.06 });
      ton({ t, f0: 104, f1: 76, d: 0.6, v: 0.18, type: "sawtooth", lp: 450, a: 0.06 });
    },
    // le chevalier encaisse
    aie() {
      const t = ctx.currentTime;
      ton({ t, f0: 140, f1: 55, d: 0.18, v: 0.5 });
      ton({ t, f0: 330, f1: 160, d: 0.16, v: 0.1, type: "square", lp: 1200 });
    },
    // un ennemi tombe : « pouf »
    mort(o) {
      const t = ctx.currentTime;
      souffle({ t, f0: 2200, f1: 180, d: 0.3, v: 0.36, filtre: "lowpass", a: 0.01 });
      if (o && o.boss) { ton({ t, f0: 90, f1: 35, d: 1.2, v: 0.45 }); metal(t, 520, 0.12, 1.4, 0.6); }
    },
    piece() {
      const t = ctx.currentTime;
      ton({ t, f0: f(91), d: 0.06, v: 0.07, type: "square", lp: 5000 });
      ton({ t: t + 0.055, f0: f(96), d: 0.18, v: 0.07, type: "square", lp: 5000 });
    },
    coeur() { [79, 84, 88].forEach((m, i) => ton({ t: ctx.currentTime + i * 0.07, f0: f(m), d: 0.3, v: 0.08, type: "triangle", rev: 0.3 })); },
    objet() { [72, 76, 79, 84].forEach((m, i) => ton({ t: ctx.currentTime + i * 0.08, f0: f(m), d: 0.4, v: 0.09, type: "triangle", rev: 0.35 })); },
    niveau() {
      const t = ctx.currentTime;
      [60, 64, 67, 72, 76].forEach((m, i) => ton({ t: t + i * 0.09, f0: f(m), d: 0.9, v: 0.09, type: "triangle", rev: 0.5 }));
      ton({ t: t + 0.45, f0: f(84), d: 1.2, v: 0.05, rev: 0.6 });
    },
    // changer d'arme : la lame sort du fourreau
    arme() {
      const t = ctx.currentTime;
      souffle({ t, f0: 2500, f1: 7000, d: 0.16, v: 0.12, filtre: "highpass", a: 0.02 });
      metal(t + 0.12, 2100, 0.05, 0.25, 0.2);
    },
  };
  function jouer(nom, o) {
    if (!pret() || !reglages.sons || !SONS[nom]) return;
    // anti-mitraille : le même son pas plus d'une fois toutes les 45 ms (les pièces arrivent en grappe)
    const now = ctx.currentTime;
    if (derniers[nom] && now - derniers[nom] < 0.045) return;
    derniers[nom] = now;
    try { SONS[nom](o || {}); } catch (e) {}
  }

  // ------------------------------------------------------------ musique
  // Calme : ré dorien, luth pincé et nappes douces (village, forêt). Combat : ré mineur, tambours et ostinato.
  const MORCEAUX = {
    calme: {
      bpm: 70, mesures: 2,               // un accord dure 2 mesures
      grilles: [
        [[50, 53, 57], [48, 52, 55], [46, 50, 53], [48, 52, 55]],     // Rém Do Sib Do
        [[50, 53, 57], [53, 57, 60], [48, 52, 55], [45, 48, 52]],     // Rém Fa Do Lam
      ],
      gamme: [62, 64, 65, 67, 69, 72, 74, 76, 77, 79, 81],
    },
    combat: {
      bpm: 112, mesures: 1,
      grilles: [
        [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]],     // Rém Sib Solm La
        [[50, 53, 57], [48, 52, 55], [46, 50, 53], [45, 49, 52]],     // Rém Do Sib La
      ],
      gamme: [62, 64, 65, 67, 69, 70, 73, 74, 76, 77],
    },
  };
  let mode = null, voulu = null, prochaine = 0, temps = 0, grille = null, iAccord = 0, gainMode = null, note = 7;
  const tic = setInterval(planifier, 50);
  function musique(m) {
    if (m === voulu) return;
    voulu = m;
  }
  function changer(m, t) {
    // l'ancien morceau s'éteint doucement, le nouveau commence sur un temps fort
    if (gainMode) { const g = gainMode; g.gain.setTargetAtTime(0, t, 0.6); setTimeout(() => g.disconnect(), 5000); }
    mode = m; gainMode = null;
    if (!m) return;
    gainMode = ctx.createGain(); gainMode.gain.value = 0.0001;
    gainMode.gain.setTargetAtTime(1, t, m === "calme" ? 1.2 : 0.15);
    gainMode.connect(busMus);
    temps = 0; iAccord = 0;
    const M = MORCEAUX[m === "boss" ? "combat" : m];
    grille = M.grilles[(Math.random() * M.grilles.length) | 0];
  }
  function planifier() {
    if (!pret()) return;
    const now = ctx.currentTime;
    if (prochaine < now) prochaine = now + 0.05;            // retard (onglet en pause…)
    if (!reglages.musique) { if (mode) changer(null, now); return; }
    for (let i = 0; i < 24 && prochaine < now + 0.25; i++) {
      if (voulu !== mode) {
        // passage au combat : tout de suite ; retour au calme : au début d'une mesure
        const urgent = !mode || !voulu || voulu === "combat" || voulu === "boss";
        if (urgent || temps % 8 === 0) changer(voulu, prochaine);
      }
      if (!mode) { prochaine = now + 0.25; break; }
      const M = MORCEAUX[mode === "boss" ? "combat" : mode];
      const croche = 30 / M.bpm;
      jouerCroche(M, prochaine, croche);
      prochaine += croche;
      temps++;
    }
  }
  function jouerCroche(M, t, cr) {
    const parAccord = 8 * M.mesures, pos = temps % parAccord;
    if (pos === 0 && temps > 0) {
      iAccord = (iAccord + 1) % grille.length;
      if (iAccord === 0) grille = M.grilles[(Math.random() * M.grilles.length) | 0];
    }
    const ac = grille[iAccord], dest = gainMode;
    if (mode === "calme") {
      if (pos === 0) {
        // nappe : l'accord tenu, très doux, une octave plus haut
        for (const m of ac) {
          ton({ t, f0: f(m + 12), d: parAccord * cr * 0.9, v: 0.05, a: 1.4, type: "triangle", lp: 900, dest, rev: 0.6, pan: (m % 3 - 1) * 0.3 });
          ton({ t, f0: f(m + 12), d: parAccord * cr * 0.9, v: 0.03, a: 1.6, type: "sine", detune: 7, dest, rev: 0.6 });
        }
        ton({ t, f0: f(ac[0] - 12), d: 8 * cr * 1.2, v: 0.14, a: 0.05, type: "sine", dest });     // basse
      }
      if (pos === 8 && M.mesures > 1) ton({ t, f0: f(ac[0] - 12), d: 6 * cr, v: 0.1, a: 0.05, type: "sine", dest });
      // luth : promenade sur la gamme, qui préfère les notes de l'accord
      if (Math.random() < (pos % 2 ? 0.32 : 0.62)) {
        note = Math.max(0, Math.min(M.gamme.length - 1, note + [-2, -1, -1, 1, 1, 2, 0][(Math.random() * 7) | 0]));
        let m = M.gamme[note];
        if (pos % 4 === 0) { const ch = ac.map((x) => x + 12).concat(ac.map((x) => x + 24)); m = ch.reduce((b, x) => Math.abs(x - m) < Math.abs(b - m) ? x : b, ch[0]); }
        luth(t, m, 0.07, dest);
      }
    } else {
      const boss = mode === "boss";
      // tambours : BOM . . bom . . BOM . | et le petit tambour sur les contretemps
      const tam = [1, 0, 0, 0.6, 0, 0, 0.8, 0][pos % 8];
      if (tam) tambour(t, tam * (boss ? 1.1 : 0.9), dest);
      if (pos % 2 === 1 && (boss || Math.random() < 0.6)) souffle({ t, f0: 3200, d: 0.05, v: boss ? 0.05 : 0.035, q: 0.8, dest });
      // ostinato grave sur chaque croche
      ton({ t, f0: f(ac[0] - 12 + (pos % 4 === 3 ? 12 : 0)), d: cr * 0.9, v: pos % 4 === 0 ? 0.12 : 0.07, a: 0.004, type: "sawtooth", lp: 900, lp1: 220, dest });
      // cordes : l'accord à chaque mesure
      if (pos === 0) for (const m of ac) ton({ t, f0: f(m + 12), d: 8 * cr * 0.95, v: 0.03, a: 0.12, type: "sawtooth", lp: 1300, dest, rev: 0.4, pan: (m % 3 - 1) * 0.35 });
      // motif aigu une mesure sur deux
      if (temps % 16 >= 8 && Math.random() < 0.45) {
        note = Math.max(0, Math.min(M.gamme.length - 1, note + [-1, 1, 1, -2, 2][(Math.random() * 5) | 0]));
        luth(t, M.gamme[note], 0.05, dest);
      }
    }
  }
  function luth(t, m, v, dest) {
    ton({ t, f0: f(m), d: 1.1, v, a: 0.004, type: "triangle", lp: 3200, lp1: 700, dest, rev: 0.45, pan: (Math.random() - 0.5) * 0.5 });
    ton({ t, f0: f(m), d: 0.5, v: v * 0.35, a: 0.003, type: "sawtooth", lp: 2400, lp1: 500, dest, rev: 0.3, detune: 4 });
  }
  function tambour(t, k, dest) {
    ton({ t, f0: 105, f1: 46, d: 0.32, v: 0.4 * k, glisse: 0.16, dest });
    souffle({ t, f0: 380, d: 0.07, v: 0.16 * k, filtre: "lowpass", dest });
  }

  function regler(cle, val) {
    reglages[cle] = val; garder();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (cle === "sons") bus.gain.setTargetAtTime(val ? VOL_SONS : 0, t, 0.05);
    if (cle === "musique") { busMus.gain.setTargetAtTime(val ? VOL_MUS : 0, t, 0.3); }
  }

  // niveau de sortie (crête sur ~0,1 s), pour les tests : 0 = silence, 1 = saturation
  let ana = null;
  function niveau() {
    if (!ctx) return -1;
    if (!ana) { ana = ctx.createAnalyser(); ana.fftSize = 4096; maitre.connect(ana); }
    const d = new Float32Array(ana.fftSize); ana.getFloatTimeDomainData(d);
    let m = 0; for (const v of d) m = Math.max(m, Math.abs(v));
    return m;
  }
  window.Sons = { jouer, musique, regler, reglages, debloquer, niveau, get etat() { return ctx ? ctx.state : "aucun"; }, get mode() { return mode; } };
  void tic;
})();
