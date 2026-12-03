/* =========================================================
   画面・演出・音
   文言や確率は settings.html、見た目は style.html で変えられます
   ========================================================= */
(function () {
  const C = CONFIG;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  let part = 0, L = null, busy = false, sound = true, fast = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * (fast ? 0.35 : 1)));
  const retrig = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };

  /* =================== 音（すべてその場で合成） =================== */
  let ac = null, master = null;
  function AC() {
    if (!sound) return null;
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        const comp = ac.createDynamicsCompressor();
        master = ac.createGain();
        master.gain.value = 0.75;
        master.connect(comp);
        comp.connect(ac.destination);
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function tone(type, f0, f1, t, dur, vol) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, vol, hp, bp) {
    const n = ac.createBufferSource(), b = ac.createBuffer(1, Math.max(1, (ac.sampleRate * dur) | 0), ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = bp ? "bandpass" : "highpass";
    f.frequency.value = hp;
    if (bp) f.Q.value = 8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.buffer = b; n.connect(f); f.connect(g); g.connect(master);
    n.start(t);
  }
  // 金属っぽい「キラーン」（FM合成のベル）
  function bell(f, t, dur, vol) {
    const c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
    c.frequency.value = f; m.frequency.value = f * 3.51;
    mg.gain.setValueAtTime(f * 2.2, t);
    mg.gain.exponentialRampToValueAtTime(1, t + dur);
    m.connect(mg); mg.connect(c.frequency);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    c.connect(g); g.connect(master);
    c.start(t); m.start(t); c.stop(t + dur + 0.05); m.stop(t + dur + 0.05);
  }
  // 人の声っぽい和音
  function voice(f, t, dur, vol) {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain();
    o1.type = o2.type = "sawtooth";
    o1.frequency.value = f; o2.frequency.value = f * 1.005;
    lf.frequency.value = 5.3; lg.gain.value = f * 0.007;
    lf.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    lp.type = "lowpass"; lp.frequency.value = 1200; lp.Q.value = 4;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.setValueAtTime(vol, t + dur - 0.3);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
    [o1, o2, lf].forEach((o) => { o.start(t); o.stop(t + dur + 0.05); });
  }
  const KIRA = [1568, 1760, 2093, 2349, 2637, 3136, 3520, 4186];
  const CH = [[261.6, 329.6, 392], [261.6, 329.6, 392], [261.6, 329.6, 392], [261.6, 329.6, 392, 587.3], [220, 261.6, 329.6, 392, 493.9], [130.8, 261.6, 329.6, 392, 493.9, 587.3], [98, 196, 293.7, 370, 440, 554.4, 659.3]];
  let jaraTimer = null;
  const S = {
    // ボタンを押したとき「チャリーン」
    btn() { if (!AC()) return; const t = ac.currentTime; noise(t, 0.02, 0.25, 5000); bell(1568, t, 0.35, 0.12); bell(2349, t + 0.05, 0.45, 0.1); },
    // キラキラ（きらびやかな音の粒）
    kira(n = 12, len = 0.8, vol = 0.07) { if (!AC()) return; const t = ac.currentTime; for (let i = 0; i < n; i++) bell(KIRA[rnd(0, KIRA.length - 1)] * (Math.random() < 0.3 ? 2 : 1), t + Math.random() * len, 0.4, vol); },
    // 回すボタン：玉がはじかれる音＋上がっていく音＋キラキラ
    press() {
      if (!AC()) return; const t = ac.currentTime;
      for (let i = 0; i < 14; i++) noise(t + i * 0.025 + Math.random() * 0.01, 0.03, 0.18, 6500, true);
      tone("square", 300, 1800, t, 0.3, 0.08); bell(2093, t + 0.05, 0.5, 0.12); S.kira(10, 0.6);
    },
    // リールが回っている間の「ジャラジャラ」
    jaraStart() { S.jaraStop(); if (!AC()) return; jaraTimer = setInterval(() => { if (!ac) return; const t = ac.currentTime; noise(t, 0.025, 0.07, 5000 + Math.random() * 3000, true); if (Math.random() < 0.25) bell(KIRA[rnd(0, 7)], t, 0.2, 0.025); }, 70); },
    jaraStop() { clearInterval(jaraTimer); jaraTimer = null; },
    stop(tier) { if (!AC()) return; const n = ac.currentTime; tone("sine", tier >= 4 ? 120 : 180, 45, n, 0.16, tier >= 4 ? 0.8 : 0.45); bell([0, 700, 880, 1047, 1319, 1568, 2093][tier] || 600, n, 0.25, 0.04 + tier * 0.015); },
    yokoku(lv) {
      if (!AC()) return; const t = ac.currentTime;
      if (lv <= 2) { tone("triangle", 880, 1320, t, 0.25, 0.25); S.kira(6, 0.3); }
      else if (lv <= 4) { tone("sawtooth", 150, 1600, t, 0.55, 0.22); tone("square", 1568, null, t + 0.5, 0.3, 0.15); S.kira(12, 0.7); }
      else { for (let i = 0; i < 6; i++) tone("sawtooth", i % 2 ? 700 : 1050, null, t + i * 0.11, 0.1, 0.18); tone("sawtooth", 80, 2400, t + 0.66, 0.7, 0.2); S.kira(24, 1.2, 0.08); }
    },
    // リーチ「キュインキュイン」
    reach(tier) {
      if (!AC()) return; const n = ac.currentTime;
      for (let i = 0; i < 4; i++) tone("square", 700, 2400, n + i * 0.18, 0.16, 0.09);
      for (let i = 0; i < 6; i++) tone("sawtooth", i % 2 ? 660 : 990, null, n + 0.7 + i * 0.12, 0.11, 0.1);
      if (tier >= 6) tone("sawtooth", 90, 2600, n + 0.2, 0.9, 0.22);
      S.kira(8, 1);
    },
    cut() { if (!AC()) return; const t = ac.currentTime; noise(t, 0.4, 0.3, 500); tone("square", 60, 40, t, 0.5, 0.4); bell(3136, t + 0.15, 0.8, 0.1); },
    // 大当たり：ファンファーレ＋和音＋コイン＋ボイパ＋キラキラ
    party(tier) {
      if (!AC()) return; const t = ac.currentTime;
      const mel = tier >= 6 ? [523, 659, 784, 1047, 784, 1047, 1319, 1568, 2093] : [523, 659, 784, 1047, 1319];
      for (let i = 0; i < 4; i++) tone("square", 800, 2600, t + i * 0.12, 0.11, 0.07);
      mel.forEach((f, i) => { tone("square", f, null, t + 0.4 + i * 0.09, 0.12, 0.12); bell(f * 2, t + 0.4 + i * 0.09, 0.3, 0.05); });
      const t2 = t + 0.4 + mel.length * 0.09;
      CH[tier].forEach((f, i) => voice(f, t2 + (tier >= 6 ? i * 0.05 : 0), 1.8, 0.2 / CH[tier].length + 0.03));
      for (let i = 0; i < (tier >= 6 ? 34 : 18); i++) bell(2400 + Math.random() * 2400, t2 + 0.1 + i * 0.05, 0.25, 0.04);
      for (let i = 0; i < 12; i++) { const tt = t2 + i * 0.14; if (i % 4 === 0) tone("sine", 150, 45, tt, 0.14, 0.55); noise(tt, 0.05, i % 4 === 2 ? 0.3 : 0.08, i % 4 === 2 ? 1500 : 7000); }
      S.kira(tier >= 6 ? 40 : 20, 2.2, 0.06);
    },
    small(best) { if (!AC()) return; const t = ac.currentTime; CH[Math.max(1, best)].forEach((f) => voice(f, t, 0.9, 0.05)); if (best >= 3) S.kira(5, 0.4); },
    up() { if (!AC()) return; const t = ac.currentTime; tone("square", 1047, 1568, t, 0.12, 0.1); bell(2637, t + 0.05, 0.3, 0.07); },
    roll() { if (!AC()) return; const t = ac.currentTime; for (let i = 0; i < 20; i++) noise(t + i * 0.05, 0.04, 0.1 + i * 0.01, 900); },
    good() { if (!AC()) return; const t = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => { tone("square", f, null, t + i * 0.08, 0.14, 0.12); bell(f * 2, t + i * 0.08, 0.3, 0.05); }); S.kira(10, 0.8); },
    bad() { if (!AC()) return; const t = ac.currentTime; tone("sine", 420, 140, t, 0.8, 0.25); },
    die() { if (!AC()) return; const t = ac.currentTime; tone("sine", 800, 40, t, 0.5, 0.3); },
  };

  /* =================== 演出（ギラギラ） =================== */
  const GOLD = ["#fff6c2", "#f2c230", "#ffffff", "#ffb02e"];
  const RAINBOW = ["#ff5a5f", "#ffb02e", "#ffe14d", "#4fd18b", "#3d9bff", "#c06bff", "#ffffff"];
  function flash(c) { const f = $("#ovFlash"); f.style.background = c; retrig(f, "go"); }
  // ストロボ：色を変えながら何度も光らせる
  async function strobe(cols, n = 6, ms = 70) {
    const f = $("#ovFlash");
    for (let i = 0; i < n; i++) { f.style.background = cols[i % cols.length]; f.classList.remove("go"); f.style.opacity = 0.75; await sleep(ms); f.style.opacity = 0; await sleep(ms * 0.6); }
    f.style.opacity = "";
  }
  function edge(c) { const e = $("#ovEdge"); e.style.setProperty("--c", c); retrig(e, "go"); }
  // 大きな文字（burst=true で背景に回転する光線）
  // 液晶の中に文字を出す（液晶が暗くなり、その色の光の中に文字が浮かぶ）
  // c: 3以下＝緑／4＝赤／5＝金／6＝虹　mode: "" ふつう／"cut" カットイン（横帯）
  let lcdTimer = null;
  function lcdShow(t, c = 5, mode = "", ms = 1300) {
    const fx = $("#lcdfx"), tx = $("#lcdT"), lcd = $("#cab .lcd");
    const col = c >= 6 ? "rb" : c >= 5 ? "gold" : c >= 4 ? "red" : "green";
    tx.textContent = t;
    tx.className = "mt " + (col === "gold" ? "" : col);
    fx.className = "lcdfx k-" + col + (mode ? " " + mode : "");
    fx.style.setProperty("--dur", ms + "ms");
    void fx.offsetWidth; fx.classList.add("go");
    lcd.classList.add("yk");
    clearTimeout(lcdTimer); lcdTimer = setTimeout(() => lcd.classList.remove("yk"), ms);
  }
  function word(t, c = 5) { lcdShow(t, c); }
  function cutIn(c, t) { S.cut(); lcdShow(t, c, "cut", 1400); }
  function shake(big) { const cab = $("#cab"); cab.classList.remove("shake", "shake-xl"); void cab.offsetWidth; cab.classList.add(big ? "shake-xl" : "shake"); }
  // 背景の回転する光線（"" ふつう／"on" 回転中／"hot" リーチ／"rb" 虹）
  function rays(m) { $("#rays").className = m || ""; }
  function clearFx() {
    ["ovWord", "ovFlash", "ovEdge", "ovCut", "lcdfx"].forEach((id) => { const el = document.getElementById(id); if (el) el.classList.remove("go"); });
    const lcd = document.querySelector("#cab .lcd"); if (lcd) lcd.classList.remove("yk", "blackout");
    rays("");
  }
  /* 紙吹雪・星・コイン */
  const cv = $("#fx"), cx = cv.getContext("2d");
  let ps = [], raf = 0;
  function party(tier) {
    cv.width = innerWidth; cv.height = innerHeight;
    const cols = tier >= 6 ? RAINBOW : GOLD, W = cv.width, H = cv.height, n = tier >= 6 ? 240 : 140;
    for (let i = 0; i < n; i++) ps.push({ k: "c", x: Math.random() * W, y: -20 - Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, r: 4 + Math.random() * 7, a: Math.random() * 6, c: cols[i % cols.length], life: 240 });
    // 中央からはじける星とコイン
    for (let i = 0; i < (tier >= 6 ? 90 : 50); i++) {
      const ang = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 9;
      ps.push({ k: i % 3 ? "s" : "o", x: W / 2, y: H * 0.42, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 3, g: 0.18, r: 6 + Math.random() * 10, a: Math.random() * 6, c: cols[i % cols.length], life: 120 + Math.random() * 60 });
    }
    if (!raf) raf = requestAnimationFrame(loop);
  }
  function star(x, y, r, a) {
    cx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.25 : r, t = (i * Math.PI) / 4 + a; cx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); }
    cx.closePath(); cx.fill();
  }
  function loop() {
    cx.clearRect(0, 0, cv.width, cv.height);
    ps = ps.filter((p) => p.life-- > 0 && p.y < cv.height + 30);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.a += 0.15;
      if (p.g) { p.vy += p.g; p.vx *= 0.99; }
      cx.save(); cx.fillStyle = p.c;
      if (p.k === "c") { cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); }
      else if (p.k === "n") { cx.font = `900 ${p.r}px serif`; cx.shadowColor = p.c; cx.shadowBlur = 14; cx.fillText(p.ch, p.x, p.y + Math.sin(p.a) * 6); }
      else if (p.k === "s") { cx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(p.a * 2)); cx.shadowColor = "#fff"; cx.shadowBlur = 12; star(p.x, p.y, p.r, p.a * 0.3); }
      else { cx.translate(p.x, p.y); cx.scale(Math.abs(Math.cos(p.a)), 1); cx.fillStyle = "#f2c230"; cx.beginPath(); cx.arc(0, 0, p.r * 0.7, 0, 7); cx.fill(); cx.fillStyle = "#fff6c2"; cx.beginPath(); cx.arc(-p.r * 0.2, -p.r * 0.2, p.r * 0.25, 0, 7); cx.fill(); }
      cx.restore();
    }
    raf = ps.length ? requestAnimationFrame(loop) : 0;
    if (!raf) cx.clearRect(0, 0, cv.width, cv.height);
  }
  const marq = (t) => { $("#marq").textContent = t; };
  // 電飾（順番に光が走る）
  function bulbs() {
    let h = "", k = 0;
    const put = (st) => { h += `<i style="${st};animation-delay:${(k++ * 0.045).toFixed(3)}s"></i>`; };
    for (let i = 0; i <= 14; i++) put(`left:${(i / 14) * 100}%;top:0`);
    for (let i = 1; i < 8; i++) put(`right:0;top:${(i / 8) * 100}%`);
    for (let i = 14; i >= 0; i--) put(`left:${(i / 14) * 100}%;bottom:0`);
    for (let i = 7; i >= 1; i--) put(`left:0;top:${(i / 8) * 100}%`);
    $("#bulbs").innerHTML = h;
  }

  /* =================== リール =================== */
  const cell = (t, g, c = "") => `<div class="cell t${t} ${c}">+${g}</div>`;
  const randCell = () => { const t = [0, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6][rnd(0, 10)]; return cell(t, rnd(C.reel.min[t], C.reel.max[t])); };
  function buildReels() {
    $("#reels").innerHTML = L.P.stats.map((n, i) =>
      `<div class="reel${i === L.good ? " good" : ""}"><div class="plate" id="pl${i}"><span class="nm">${esc(n)}</span>${i === L.good ? '<span class="tag">得意</span>' : i === L.bad ? '<span class="tag bad">苦手</span>' : ""}<span class="gr"></span><span class="v"></span></div><div class="win" id="w${i}"><div class="strip">${cell(0, "?")}</div></div></div>`
    ).join("");
    L.P.stats.forEach((_, i) => paintPlate(i, false));
  }
  function paintPlate(i, anim) {
    const v = L.vals[i], [, g, c] = E.gradeOf(v), pl = $("#pl" + i), gr = pl.querySelector(".gr"), old = gr.textContent;
    gr.textContent = g; gr.style.color = c; pl.querySelector(".v").textContent = v;
    if (anim && old && old !== g) { retrig(pl, "up"); S.up(); }
  }
  function startSpin(i) { const w = $("#w" + i); let h = ""; for (let k = 0; k < 6; k++) h += randCell(); w.querySelector(".strip").innerHTML = h + h; w.className = "win spin"; }
  function stopReel(i, t, g) { const w = $("#w" + i); w.className = "win"; w.querySelector(".strip").innerHTML = cell(t, g, "land"); S.stop(t); }
  // 復活演出：いったん低い当たり（または＋0）で止めてハズレに見せる → 液晶が落ちる → 復活して本当の当たりへ
  async function reviveSeq(i, t, g, fromZero) {
    const fakeT = fromZero ? 0 : Math.max(1, t - 2 - Math.floor(Math.random() * 2));
    const fakeG = fromZero ? 0 : C.reel.min[fakeT] + Math.floor(Math.random() * (C.reel.max[fakeT] - C.reel.min[fakeT] + 1));
    const w = $("#w" + i), lcd = $("#cab .lcd");
    stopReel(i, fakeT, fakeG); rays(""); $("#cab").classList.remove("hot");
    await sleep(650);
    // 液晶が落ちる
    w.classList.add("dying"); S.die(); lcd.classList.add("blackout"); await sleep(700);
    // 復活
    lcd.classList.remove("blackout");
    S.reach(t); lcdShow(fromZero ? "＋0から復活！" : "復活！！", t, "", 1100);
    $("#cab").classList.add("hot"); w.className = "win spin slow reach" + (t >= 6 ? " r6" : "");
    w.querySelector(".strip").innerHTML = [...Array(6)].map(randCell).join("").repeat(2);
    await sleep(900);
    stopReel(i, t, g); $("#cab").classList.remove("hot");
    strobe(t >= 6 ? RAINBOW : t >= 5 ? GOLD : ["#ff2a2a", "#ffffff"], t >= 5 ? 8 : 4); shake(true); rays(t >= 5 ? "rb" : "hot");
    await sleep(500);
  }

  /* =================== 表示 =================== */
  function paintRail() {
    const groups = [["1年", 4], ["2年", 4], ["3年", 4], ["4年", 4], ["社会人", 3]];
    let i = 0;
    $("#rail").innerHTML = groups.map(([n, k]) => {
      let h = "";
      for (let j = 0; j < k; j++, i++) { const t = L.lamps[i]; h += `<i class="lamp${i === L.turn && !L.done ? " now" : ""}${L.rushT[i] ? " rush" : ""}"${t != null ? ` data-t="${t}"` : ""}></i>`; }
      return `<div class="grp" style="flex:${k}"><div class="lamps">${h}</div><small>${n}</small></div>`;
    }).join("");
  }
  function paintHud() {
    $("#yr").textContent = L.done ? "おつかれさま" : E.label(L.turn);
    $("#env").textContent = `${C.regions[L.region].name}／${L.P.name}／「${L.band}」${L.bands.length > 1 ? "ほか" : ""}｜バンド${L.bands.length}/${C.bands.max}${L.mode === "gachi" && L.turn < 16 ? "（" + C.gachi.name + "あり）" : ""}`;
    $("#ttl").textContent = L.done ? "" : `${E.label(L.turn)}の成長`;
    $("#tot").textContent = E.total(L);
    $("#rank").textContent = L.turn ? E.rank(L).toLocaleString() + "位" : "-";
    $("#rankR").textContent = L.turn ? `${C.regions[L.region].name} ${E.rankRegion(L).toLocaleString()}位／${E.regionN(L).toLocaleString()}人` : `${C.regions[L.region].name} ${E.regionN(L).toLocaleString()}人`;
    $("#role").textContent = C.roles[L.role];
    paintRail(); drawAbil(); paintGoal();
    $("#cab").classList.toggle("rush", L.rush > 0);
  }
  function countUp(from, to) {
    const el = $("#tot"), t0 = performance.now(), d = fast ? 250 : 700;
    (function f(n) { const k = Math.min(1, (n - t0) / d); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
  }
  function drawAbil() {
    const c0 = 130, c1 = 118, R = 78, ang = (i) => -Math.PI / 2 + (i * Math.PI) / 3, pt = (i, v) => [c0 + Math.cos(ang(i)) * R * v, c1 + Math.sin(ang(i)) * R * v];
    let h = "";
    [0.25, 0.5, 0.75, 1].forEach((v) => { h += `<polygon points="${[0, 1, 2, 3, 4, 5].map((i) => pt(i, v).join(",")).join(" ")}" fill="none" stroke="#3a1626" stroke-width="1.5"/>`; });
    h += `<polygon points="${L.vals.map((v, i) => pt(i, 0.06 + (0.94 * v) / 100).join(",")).join(" ")}" fill="rgba(255,90,95,.35)" stroke="#ff5a5f" stroke-width="2.5"/>`;
    L.P.stats.forEach((n, i) => { const [x, y] = pt(i, 1.2); h += `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="${n.length > 5 ? 10 : 12}" font-weight="700" fill="#c9a3b1">${esc(n)}</text>`; });
    $("#radar").innerHTML = h;
    $("#rows").innerHTML = rowsHTML();
  }
  function rowsHTML() {
    return L.P.stats.map((n, i) => { const v = L.vals[i], [, g, c] = E.gradeOf(v); return `<div><span>${esc(n)}</span><span class="g" style="color:${c}">${g}</span><span class="bar"><i style="width:${v}%;background:${c}"></i></span><b>${v}</b></div>`; }).join("");
  }
  const log = (t, text) => $("#log").insertAdjacentHTML("afterbegin", `<li><span class="t">${esc(t)}</span>${esc(text)}</li>`);

  /* =================== 1季節を回す =================== */
  /* =================== パチンコ演出（強化） =================== */
  const vib = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  const HORYU = ["#ffffff", "#ffffff", "#3d8bff", "#2fd47a", "#ff3b4a", "#ffd34d", "rb"];
  // 保留変化：回す前に保留玉の色が変わる（期待度の目安。ガセもある）
  async function horyu(lv) {
    const el = $("#horyu");
    if (!el) return;
    // 保留変化は期待度が高いときだけ、ときどき起きる
    let target = lv >= 4 ? (Math.random() < 0.55 ? lv : 0) : lv === 3 ? (Math.random() < 0.25 ? 3 : 0) : Math.random() < 0.03 ? 2 : 0;
    el.className = "horyu";
    if (target < 2) return;
    for (let k = 2; k <= target; k++) {
      el.className = "horyu c" + k + " pop";
      if (AC()) { const t = ac.currentTime; tone("square", 600 + k * 220, 2400, t, 0.18, 0.1); bell(1568 + k * 200, t + 0.05, 0.4, 0.1); }
      vib(30); await sleep(380);
    }
  }
  // ステップアップ予告：STEP1→STEP2→…と上がっていく
  async function stepUp(lv) {
    const steps = Math.max(0, lv - 1), col = [3, 3, 4, 4, 5, 6];
    for (let s = 1; s <= steps; s++) {
      lcdShow(`STEP ${s}`, col[s] || 6, "step", 520);
      if (AC()) { const t = ac.currentTime; tone("square", 440 * Math.pow(1.26, s), null, t, 0.16, 0.12); bell(1320 * Math.pow(1.12, s), t + 0.04, 0.3, 0.08); }
      if (s >= 3) strobe(s >= 5 ? RAINBOW : ["#ff2a2a", "#ffe066"], 2, 50);
      await sleep(430);
    }
  }
  // 群予告：音符の群れが画面を横切る
  function swarm(n = 40, rb = false) {
    cv.width = innerWidth; cv.height = innerHeight;
    const cols = rb ? RAINBOW : ["#ffe27a", "#ffffff", "#ffd34d"];
    for (let i = 0; i < n; i++) ps.push({ k: "n", x: -40 - Math.random() * cv.width * 0.8, y: cv.height * (0.15 + Math.random() * 0.6), vx: 9 + Math.random() * 6, vy: (Math.random() - 0.5) * 1.2, r: 16 + Math.random() * 18, a: Math.random() * 6, c: cols[i % cols.length], life: 160, ch: ["♪", "♫", "♬"][i % 3] });
    if (!raf) raf = requestAnimationFrame(loop);
    if (AC()) { const t = ac.currentTime; for (let i = 0; i < 10; i++) bell(1568 + Math.random() * 1500, t + i * 0.06, 0.2, 0.05); }
  }
  // 擬似連：いったん全部「？」で止まって、また回り出す（擬似2・擬似3）
  async function giji(count) {
    for (let k = 2; k <= count; k++) {
      await sleep(450);
      for (let i = 0; i < 6; i++) { const w = $("#w" + i); w.className = "win"; w.querySelector(".strip").innerHTML = cell(0, "?", "land"); }
      S.stop(4); vib(40); await sleep(380);
      lcdShow(`擬似${k}`, k >= 3 ? 6 : 5, "", 900); strobe(k >= 3 ? RAINBOW : GOLD, 3, 60); shake(); S.yokoku(k >= 3 ? 6 : 4);
      for (let i = 0; i < 6; i++) startSpin(i);
      await sleep(800);
    }
  }
  // PUSHボタン：押すまで（または数秒たつまで）止まらない
  async function pushButton(t) {
    const lcd = $("#cab .lcd");
    lcd.insertAdjacentHTML("beforeend", `<button type="button" class="pushbtn${t >= 6 ? " rb" : ""}" id="pushBtn"><span>PUSH!</span></button>`);
    const b = $("#pushBtn");
    S.yokoku(5); vib([60, 40, 60]);
    await new Promise((res) => { const to = setTimeout(res, fast ? 2000 : 5000); b.addEventListener("click", () => { clearTimeout(to); res(); }, { once: true }); });
    b.classList.add("pressed"); vib(200);
    if (AC()) { const n = ac.currentTime; tone("sawtooth", 80, 3000, n, 0.6, 0.25); noise(n, 0.4, 0.4, 600); }
    strobe(t >= 6 ? RAINBOW : GOLD, 6, 55); shake(true);
    await sleep(350); b.remove();
  }
  // 役物：虹のとき、上から王冠が落ちてくる
  function yakumono() {
    const lcd = $("#cab .lcd");
    lcd.insertAdjacentHTML("beforeend", `<div class="yakumono" id="yaku"><svg viewBox="0 0 100 64" aria-hidden="true"><defs><linearGradient id="ykg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#f7c948"/><stop offset=".55" stop-color="#a86400"/><stop offset="1" stop-color="#ffd34d"/></linearGradient></defs><path d="M8 54 L4 16 L28 34 L50 6 L72 34 L96 16 L92 54 Z" fill="url(#ykg)" stroke="#3a1600" stroke-width="3" stroke-linejoin="round"/><rect x="8" y="50" width="84" height="10" rx="2" fill="url(#ykg)" stroke="#3a1600" stroke-width="3"/><circle cx="50" cy="38" r="6" fill="#e3262f"/><circle cx="28" cy="42" r="4" fill="#1e6bff"/><circle cx="72" cy="42" r="4" fill="#1e6bff"/></svg></div>`);
    if (AC()) { const n = ac.currentTime; tone("sine", 220, 40, n + 0.45, 0.5, 0.9); noise(n + 0.45, 0.3, 0.5, 200); }
    setTimeout(() => { shake(true); vib([100, 50, 200]); }, 450);
    setTimeout(() => { const y = $("#yaku"); if (y) y.remove(); }, 2200);
  }

  async function spinTurn() {
    if (busy || !L || L.done) return;
    busy = true; $("#spin").disabled = true; AC();
    const before = E.total(L), o = E.rollTurn(L), lv = o.freeze ? 0 : E.yokoku(o);
    await horyu(lv);
    S.press(); S.jaraStart(); rays("on"); $("#cab").classList.add("spinning");
    for (let i = 0; i < 6; i++) startSpin(i);
    if (o.rush === "in") { word(C.rush.name, 6); S.yokoku(5); await sleep(1100); }
    if (o.freeze) {
      // フリーズ：液晶が真っ暗になってから虹
      $("#cab .lcd").classList.add("blackout"); S.die(); await sleep(1300);
      $("#cab .lcd").classList.remove("blackout"); $("#cab").classList.add("hot"); rays("rb"); S.yokoku(6); word("フリーズ", 6); await sleep(1200);
      for (let i = 0; i < 6; i++) { stopReel(i, 6, o.gains[i]); await sleep(120); }
      strobe(RAINBOW, 10); shake(true); party(6); S.party(6); word("全員 虹！", 6); await sleep(1400);
    } else {
      if (lv) {
        if (lv >= 5 && Math.random() < 0.5) swarm(lv >= 6 ? 70 : 40, lv >= 6);
        if (lv >= 4 && Math.random() < 0.6) await stepUp(lv);
        S.yokoku(lv); vib(lv >= 4 ? [50, 30, 50] : 30);
        if (lv >= 4) { rays(lv >= 6 ? "rb" : "hot"); strobe(lv >= 6 ? RAINBOW : ["#ff2a2a", "#ffe066"], 3, 60); }
        word(C.yokoku[lv], Math.min(6, lv + 1)); await sleep(900);
      } else await sleep(500);
      // 擬似連（金・虹・全開花のときに出やすい）
      if (o.best >= 5 && Math.random() < 0.25) await giji(o.best >= 6 || o.bloom ? 3 : 2);
      else if (o.best === 4 && Math.random() < 0.04) await giji(2);
      const idx = [0, 1, 2, 3, 4, 5];
      const norm = idx.filter((i) => o.tiers[i] < 4);
      const reach = idx.filter((i) => o.tiers[i] >= 4).sort((a, b) => o.tiers[a] - o.tiers[b]);
      for (const i of norm) { stopReel(i, o.tiers[i], o.gains[i]); await sleep(200); }
      let pushed = false;
      for (const i of reach) {
        const t = o.tiers[i], w = $("#w" + i);
        $("#cab").classList.add("hot"); w.classList.add("slow", "reach"); if (t >= 6) w.classList.add("r6");
        rays(t >= 6 ? "rb" : "hot"); S.reach(t); strobe(t >= 6 ? RAINBOW : ["#ff2a2a", "#ffffff"], 4, 60);
        if (t >= 5) cutIn(t, C.cutIn[t]);
        vib(t >= 5 ? [80, 40, 80] : 40);
        await sleep(700 + t * 140);
        // 金・虹のリーチはPUSHボタン（1回の回転につき1回）
        if (t >= 5 && !pushed && Math.random() < (t >= 6 ? 0.8 : 0.45)) { pushed = true; await pushButton(t); }
        // 復活：虹の「＋0から復活」に加えて、赤・金・虹のリーチでもときどきハズレに見せてから復活する（結果は変わらない）
        if (i === o.revive) await reviveSeq(i, t, o.gains[i], true);
        else if (Math.random() < (t === 4 ? 0.12 : t === 5 ? 0.2 : 0.2)) { L.counts.fakeRevive = (L.counts.fakeRevive || 0) + 1; await reviveSeq(i, t, o.gains[i], false); }
        else { stopReel(i, t, o.gains[i]); if (t >= 5) { strobe(t >= 6 ? RAINBOW : GOLD, t >= 6 ? 8 : 5); shake(true); rays("rb"); } }
        $("#cab").classList.remove("hot"); await sleep(250);
      }
      if (o.bloom) { word("全開花", 6); strobe(RAINBOW, 8); shake(true); }
      if (o.best >= 6 && Math.random() < 0.6) yakumono();
      if (o.best >= 5) { vib(o.best >= 6 ? [200, 80, 200, 80, 400] : [150, 60, 150]); $("#cab").classList.add("win"); party(o.best); S.party(o.best); word(o.best >= 6 ? "虹 大当たり！！" : "金 大当たり！", o.best); await sleep(1200); $("#cab").classList.remove("win"); } else S.small(o.best);
    }
    S.jaraStop(); rays("");
    $("#cab").classList.remove("hot", "spinning");
    E.apply(L, o);
    for (let i = 0; i < 6; i++) paintPlate(i, true);
    const gain = E.total(L) - before, top = o.gains.indexOf(Math.max(...o.gains));
    const prevRole = L.role;
    // 新しいバンドからの誘い（上限5）
    const joined = E.tryJoin(L, o.best);
    L.maxBands = Math.max(L.maxBands || 1, L.bands.length);
    L.role = E.calcRole(L);
    log(E.label(L.turn - 1) + (o.rush === "in" ? "　RUSH突入" : "") + (o.freeze ? "　フリーズ" : "") + (o.bloom ? "　全開花" : ""), `総合 +${gain}（いちばん伸びたのは${L.P.stats[top]} +${o.gains[top]}）`);
    marq(seasonText(L.turn - 1, gain));
    paintHud(); $("#tot").textContent = before; countUp(before, E.total(L));
    if (gain >= 25) { retrig($("#tot"), "glow"); S.kira(12, 0.8); }
    // 季節の終わりのできごと（大会など）が終わるまでは、いまの季節のまま表示する
    $("#yr").textContent = E.label(L.turn - 1); $("#ttl").textContent = `${E.label(L.turn - 1)}の成長`;
    if (joined) {
      await sleep(400); S.good(); flash("#ffe066");
      word(`${L.bands.length}バンド目！`, Math.min(6, 3 + L.bands.length - 1));
      log(E.label(L.turn - 1), `バンド「${joined}」からも誘われた（バンド数 ${L.bands.length}/${C.bands.max}）`);
      await sleep(1100);
    }
    if (L.role !== prevRole && L.turn > 3) {
      await sleep(500);
      const up = L.role > prevRole;
      up ? S.good() : S.bad();
      word(up ? `${C.roles[L.role]}に昇格！` : `${C.roles[L.role]}に…`, up ? 5 : 4);
      log(E.label(L.turn - 1), `立場が「${C.roles[L.role]}」になった`);
      await sleep(1100);
    }
    await after(L.turn - 1);
    busy = false;
    if (L.done) return finish();
    paintHud(); $("#spin").disabled = false;
  }
  // 季節のできごと：候補の中からランダムに1つ（文字1つだけでも動く）
  const pickText = (v) => (Array.isArray(v) ? v[Math.floor(Math.random() * v.length)] : v);
  function seasonText(t, g) {
    const raw = t >= 16 ? pickText(C.shakaiText[t - 16] || C.shakaiText) : pickText(C.seasonText[Math.floor(t / 4)][t % 4]);
    return `${String(raw).replace("{band}", L.band).replace("{n}", t - 15)}。総合 +${g}`;
  }

  /* =================== 季節の終わりのできごと =================== */
  function modal(html) {
    return new Promise((res) => {
      $("#mbox").innerHTML = html; $("#modal").classList.add("on");
      $("#mbox").onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; $("#modal").classList.remove("on"); res(b.dataset.v); };
      const f = $("#mbox").querySelector("[data-v]"); if (f) f.focus();
    });
  }
  // ゴール（3大会の優勝）の表示
  function paintGoal() {
    const g = $("#goal");
    if (!g || !L) return;
    g.innerHTML = ["agp", "aks", "jaf"].map((k) => {
      const v = L.best[k], won = v === 4;
      return `<span class="cup${won ? " won" : ""}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v3h3v2a5 5 0 0 1-5 5h-.3A5 5 0 0 1 13 15.8V18h3v3H8v-3h3v-2.2A5 5 0 0 1 8.3 13H8a5 5 0 0 1-5-5V6h3zM5 8a3 3 0 0 0 1 2.2V8zm14 0h-1v2.2A3 3 0 0 0 19 8z"/></svg><b>${esc(C.contests[k].name)}</b><small>${won ? "優勝" : v < 0 ? "未出場" : esc(C.places[v])}</small></span>`;
    }).join("");
  }
  // 敗者復活ルーレット：ボタンを押すと3つの目が回り、そろえば本選出場（結果は先に決まっている）
  async function roulette(win) {
    const R = C.revival, sym = R.symbols, pickS = () => sym[Math.floor(Math.random() * sym.length)];
    strobe(["#ff2a2a", "#ffe066"], 4, 60); S.yokoku(4);
    $("#rds").insertAdjacentHTML("afterend", `<div class="roulette" id="rlt"><p class="rlt-t">${esc(R.name)}！ 目がそろえば本選出場</p>
      <div class="rws"><div class="rw" id="rw0">？</div><div class="rw" id="rw1">？</div><div class="rw" id="rw2">？</div></div>
      <button class="btn" type="button" id="rltBtn">ルーレットを回す</button></div>`);
    await new Promise((res) => $("#rltBtn").addEventListener("click", res, { once: true }));
    $("#rltBtn").disabled = true; $("#rltBtn").textContent = "回転中…";
    // 出る目を決める：当たりは3つそろう／外れはリーチ（左右だけそろう）か、ばらばら
    const a = pickS();
    let goal;
    if (win) goal = [a, a, a];
    else if (Math.random() < 0.65) { let m; do { m = pickS(); } while (m === a); goal = [a, m, a]; }
    else { let b2, c2; do { b2 = pickS(); c2 = pickS(); } while (b2 === a && c2 === a); goal = [a, b2, c2]; if (goal[0] === goal[2]) goal[2] = sym.find((s) => s !== a); }
    S.press(); S.jaraStart();
    const els = [0, 1, 2].map((i) => $("#rw" + i)), timers = els.map((el) => setInterval(() => { el.textContent = pickS(); }, 60));
    els.forEach((el) => el.classList.add("spin"));
    const stopAt = async (i, ms) => { await sleep(ms); clearInterval(timers[i]); els[i].classList.remove("spin"); els[i].textContent = goal[i]; els[i].classList.add("land"); S.stop(goal[0] === goal[2] && i === 2 ? 4 : 2); };
    await stopAt(0, 900);
    await stopAt(2, 500);
    if (goal[0] === goal[2]) {
      // リーチ：真ん中がゆっくり回る
      els[1].classList.add("reach"); clearInterval(timers[1]); timers[1] = setInterval(() => { els[1].textContent = pickS(); }, 160);
      S.reach(5); strobe(["#ff2a2a", "#ffffff"], 4, 60); $("#rlt .rlt-t").textContent = "リーチ！！";
      await sleep(1800); els[1].classList.remove("reach");
    }
    await stopAt(1, 300);
    S.jaraStop();
    if (win) { els.forEach((el) => el.classList.add("hit")); strobe(RAINBOW, 8); party(6); S.party(6); $("#rlt .rlt-t").textContent = "そろった！ 敗者復活！！"; }
    else { S.bad(); $("#rlt .rlt-t").textContent = "そろわず…敗者復活ならず"; }
    await sleep(1300);
    $("#rlt").remove();
  }
  async function cup(key) {
    const r = E.contest(L, key);
    const wonBefore = ["agp", "aks", "jaf"].filter((k) => L.best[k] === 4).length;
    if (r.skip) { log(E.label(L.turn - 1), `${r.c.name}（${r.c.full}）は出場を見送った`); return; }
    $("#mbox").innerHTML = `<p>${esc(r.c.full)}</p><h2>${esc(r.c.name)} 開幕</h2><ul class="rounds" id="rds"></ul>`;
    $("#modal").classList.add("on"); S.roll(); S.kira(8, 0.6); await sleep(900);
    for (const rd of r.rounds) {
      $("#rds").insertAdjacentHTML("beforeend", `<li${rd.revival ? ' class="rv"' : ""}><span>${esc(rd.n)}</span><span id="cur" class="drum" style="font-size:18px">…</span></li>`);
      if (rd.revival) await roulette(rd.win); else { S.roll(); await sleep(900); }
      const c = $("#cur"); c.removeAttribute("id");
      const ok = rd.win || rd.txt === "出場";
      c.className = ok ? "w" : "l"; c.textContent = rd.txt + (ok ? "！" : "");
      ok ? S.good() : S.bad();
      if (rd.win && rd.n === C.rounds[2]) { strobe(rd.txt === "優勝" ? RAINBOW : GOLD, 5); shake(true); }
      await sleep(450);
    }
    const pl = r.pl;
    if (pl >= 3) { rays("rb"); party(pl === 4 ? 6 : 5); S.party(pl === 4 ? 6 : 5); word(pl === 4 ? `${r.c.name} 優勝！！` : `${r.c.name} 入賞！`, pl === 4 ? 6 : 5); setTimeout(() => rays(""), 2500); }
    else if (pl === 2) { S.kira(16, 1); flash("#ffe066"); }
    await modal(`<p>${esc(r.c.full)}</p><h2>${esc(r.c.name)} ${esc(r.place)}${pl === 4 ? "！！" : pl >= 2 ? "！" : ""}</h2><ul class="rounds">${r.rounds.map((x) => `<li><span>${esc(x.n)}</span><span class="${x.win || x.txt === "出場" ? "w" : "l"}">${esc(x.txt)}</span></li>`).join("")}</ul><button class="btn" data-v="1" type="button">次へ</button>`);
    log(E.label(L.turn - 1), `${r.c.name}（${r.c.full}）${r.rounds.some((x) => x.revival && x.win) ? "敗者復活から" : ""}${r.place}`);
    paintGoal();
    // ゴール達成（3大会すべてで優勝）
    const wonNow = ["agp", "aks", "jaf"].filter((k) => L.best[k] === 4).length;
    if (wonNow > wonBefore) {
      if (wonNow === 3) { strobe(RAINBOW, 14); rays("rb"); shake(true); party(6); S.party(6); word("三冠達成！！", 6); log(E.label(L.turn - 1), "AGP・アカスパ・JAFの三冠を達成！"); await sleep(1800); }
      else { S.kira(20, 1.2); log(E.label(L.turn - 1), `ゴールまであと${3 - wonNow}大会`); }
    }
    marq(`${r.c.name}：${r.place}`);
  }
  async function drama(sub, q, p, yes, no) {
    $("#mbox").innerHTML = `<p>${esc(sub)}</p><h2>${esc(q)}</h2><div class="drum">・・・</div>`;
    $("#modal").classList.add("on"); S.roll(); await sleep(1400);
    const ok = Math.random() < p;
    if (ok) { S.good(); flash("#ffe066"); } else S.bad();
    await modal(`<p>${esc(sub)}</p><h2>${esc(ok ? yes : no)}</h2><button class="btn" data-v="1" type="button">次へ</button>`);
    return ok;
  }
  async function after(t) {
    if (t >= 16) {
      // 社会人：1・2年目はアカスパ、3年目はJAF
      await cup(C.shakaiContests[t - 16]);
      if (t === 18) {
        L.pro = Math.random() < E.proP(L);
        if (L.pro) { strobe(RAINBOW, 12); rays("rb"); shake(true); party(6); S.party(6); word("プロデビュー！！", 6); await sleep(1600); log("社会人3年目", "音楽事務所と契約。プロデビュー"); }
        L.done = true;
      }
      return;
    }
    const s = t % 4, y = Math.floor(t / 4);
    if (s === 0 && y >= 1) await cup("jaf");
    if (s === 1) await cup("agp");
    if (s === 3) {
      await cup("aks");
      if (y < 3) {
        const pq = E.quitP(L);
        L.yearBest = -1;
        const stay = await drama(`退部率 ${Math.round(pq * 100)}%`, `大学${y + 1}年の冬。サークル、続ける？`, 1 - pq, "続ける！", "サークルを離れることにした");
        if (!stay) { L.quit = `大学${y + 1}年の冬`; L.done = true; log(E.label(t), "サークルを離れた"); return; }
        log(E.label(t), `大学${y + 2}年もサークルを続ける`);
        if ((y === 1 || y === 2) && L.mode !== "gachi") await fork(y);
      } else {
        log(E.label(t), "引退ライブ。最後の1曲を歌いきった");
        // 社会人で続けるかは先に決めてから、結果だけ表示する
        const go = Math.random() < E.shakaiP(L);
        if (go) { L.shakai = true; L.end = 19; L.band = E.bandName(); L.bands = [L.band]; S.good(); flash("#ffe066"); }
        else S.small(2);
        await modal(`<p>卒業</p><h2>${go ? "社会人になっても、アカペラを続ける！" : "卒業とともにアカペラを引退"}</h2>${go ? `<p>社会人バンド「${esc(L.band)}」を結成した。</p>` : "<p>4年間おつかれさまでした。</p>"}<button class="btn" data-v="1" type="button">次へ</button>`);
        if (go) log("卒業", `社会人バンド「${L.band}」を結成`);
        else { log("卒業", "卒業とともにアカペラを引退"); L.done = true; }
      }
    }
  }
  // インカレバンドの誘い（2年の冬・3年の冬。同期の上位15%だけ）
  async function fork(y) {
    const p = E.percentile(L), when = `大学${y + 1}年 冬`, G = C.gachi, N = C.naka;
    if (p < G.offerTop) { log(when, `${G.name}からの誘いは来なかった。${N.name}で歌い続ける`); return; }
    S.good(); flash("#ffe066"); word(`${G.name}から誘い！`, 5); await sleep(1200);
    const v = await modal(`<p>${when}。他大のアカペラーから声がかかった（同期${C.cohort.toLocaleString()}人の上位${Math.max(1, Math.round((1 - p) * 100))}%）</p><h2>${esc(G.name)}に入る？</h2><div class="choices">
      <button class="choice" type="button" data-v="gachi"><b>${esc(G.name)}に入る</b><ul><li>伸び×${G.growMul}、金・虹が出やすい</li><li>大会は毎回出場、チームの強さが上がる</li><li>主力・エースの枠はせまい</li></ul></button>
      <button class="choice" type="button" data-v="naka"><b>${esc(N.name)}に残る</b><ul><li>伸びは普通、退部しにくい</li><li>大会は見送ることもある</li><li>社会人でも続けやすい</li></ul></button></div><p class="note">どちらを選んでも、優勝にもプロにも道はある。</p>`);
    L.mode = v;
    let nb = "";
    if (v === "gachi") { nb = E.bandName(); if (L.bands.length < C.bands.max) L.bands.push(nb); else L.bands[L.bands.length - 1] = nb; L.role = E.calcRole(L); }
    log(when, v === "gachi" ? `${G.name}「${nb}」にも加入（バンド数 ${L.bands.length}/${C.bands.max}）` : `誘いを断って${N.name}に残った`);
  }

  /* =================== 結果 =================== */
  function finish() {
    const r = E.result(L), b = L.best, pl = (v) => (v < 0 ? "出場なし" : C.places[v]);
    const TN = { n: "灰", r: "青", sr: "金", ssr: "虹", ur: "黒虹" };
    const cn = C.contests;
    $("#frame").className = "result fr-" + r.tier;
    $("#rc").innerHTML = `<div class="tier">${TN[r.tier]}カード</div><h2>${esc(r.title)}</h2><div style="color:var(--sub);font-weight:700">${esc(L.name)}／${esc(L.P.name)}／${esc(L.band)}</div>
      <div class="stats"><div><small>総合</small><b>${E.total(L)}</b></div><div><small>全国 ${C.cohort.toLocaleString()}人中</small><b>${E.rank(L).toLocaleString()}位</b></div>
      <div><small>${esc(C.regions[L.region].name)} ${E.regionN(L).toLocaleString()}人中</small><b>${E.rankRegion(L).toLocaleString()}位</b></div><div><small>バンド数</small><b>${L.bands.length} / ${C.bands.max}</b></div>
      <div><small>素質</small><b>${esc(C.talent.names[L.talent])}</b></div><div><small>成長型</small><b>${esc(C.growthTypes.names[L.gtype])}</b></div></div>
      <div class="rows" style="margin-top:12px;text-align:left">${rowsHTML()}</div>
      <table class="cts"><tr><td>アカペラ歴</td><td>${r.career}</td></tr><tr><td>最後の立場</td><td>${esc(C.roles[L.role])}</td></tr>
      <tr><td>ゴール（3大会優勝）</td><td>${["agp", "aks", "jaf"].filter((k) => b[k] === 4).length} / 3</td></tr><tr><td>${esc(cn.agp.name)}（夏）</td><td>${pl(b.agp)}</td></tr><tr><td>${esc(cn.aks.name)}（冬）</td><td>${pl(b.aks)}</td></tr><tr><td>${esc(cn.jaf.name)}（春）</td><td>${pl(b.jaf)}</td></tr>
      <tr><td>金／虹／RUSH</td><td>${L.counts.gold}／${L.counts.rainbow}／${L.counts.rush}回</td></tr></table>`;
    // シェア用の文字（テンプレートに入れる値）
    const won = ["agp", "aks", "jaf"].filter((k) => b[k] === 4).length, top = L.vals.indexOf(Math.max(...L.vals));
    L.shareVars = {
      称号: r.title, カード: TN[r.tier], 名前: L.name, パート: L.P.name, バンド: L.band, バンド数: L.bands.length, 総合: E.total(L), 人数: C.cohort.toLocaleString(),
      地方: C.regions[L.region].name, 地方人数: E.regionN(L).toLocaleString(), 地方順位: E.rankRegion(L).toLocaleString(),
      順位: E.rank(L).toLocaleString(), 上位: Math.max(0.1, +((E.rank(L) / C.cohort) * 100).toFixed(1)), 素質: C.talent.names[L.talent], 成長型: C.growthTypes.names[L.gtype],
      AGP: pl(b.agp), アカスパ: pl(b.aks), JAF: pl(b.jaf), ゴール: won, 残り: 3 - won, 歴: r.career,
      最高能力: `${L.P.stats[top]}${E.gradeOf(L.vals[top])[1]}`, URL: location.href.split("#")[0], タグ: C.shareTag,
      煽り: C.shareHype[r.tier] || "", 絵文字: C.shareEmoji[r.tier] || "🎤",
    };
    renderShare(0);
    const zk = zukanRecord(L, r);
    if (zk.unlocked) setTimeout(async () => { strobe(RAINBOW, 12); party(6); S.party(6); await modal(`<p>おめでとう！</p><h2>図鑑コンプリート！！</h2><p>すべての称号とできごとを集めました。${esc(C.hard.name)}で「${esc(C.hard.titlePrefix)}」の称号も集めてみよう。</p><button class="btn" data-v="1" type="button">閉じる</button>`); }, 1500);
    $("#zkNew").innerHTML = zk.added.length
      ? `<b>図鑑に ${zk.added.length} 件追加！</b>（${zk.got} / ${zk.all}）<span>${zk.added.map((x) => esc(x)).join("・")}</span>`
      : `図鑑 ${zk.got} / ${zk.all}（新しい発見はなし）`;
    show("res");
    if (r.tier !== "n") { const t = r.tier === "r" ? 4 : r.tier === "sr" ? 5 : 6; S.party(Math.max(5, t)); if (t >= 5) { party(t); strobe(t >= 6 ? RAINBOW : GOLD, 6); rays(t >= 6 ? "rb" : "on"); } } else S.small(2);
  }

  function show(n) { clearFx(); document.querySelectorAll("section").forEach((s) => s.classList.toggle("on", s.id === "s-" + n)); window.scrollTo({ top: 0 }); }
  let hardOn = false;
  function renderModes() {
    const ok = true; // ハードモードはいつでも選べる
    $("#modes").innerHTML = `<button class="mode" type="button" data-m="0" aria-pressed="${!hardOn}"><b>ノーマル</b></button>` +
      (ok ? `<button class="mode hard" type="button" data-m="1" aria-pressed="${hardOn}"><b>${esc(C.hard.name)}</b></button>`
          : `<button class="mode locked" type="button" disabled><b>🔒 ${esc(C.hard.name)}</b><span>図鑑をすべて集めると解放</span></button>`);
  }
  let region = 1; // 最初は東北を選んだ状態
  function renderRegions() {
    $("#regions").innerHTML = C.regions.map((g, i) => `<button class="region" type="button" data-i="${i}" aria-pressed="${i === region}"><b>${esc(g.name)}</b><span>${g.n.toLocaleString()}人</span></button>`).join("");
  }
  function renderParts() {
    $("#parts").innerHTML = C.parts.map((p, i) => `<button class="part" type="button" data-i="${i}" aria-pressed="${i === part}"><b>${esc(p.name)}</b><span>${esc(p.desc)}</span><span>${esc(p.stats.join("・"))}</span></button>`).join("");
  }
  const randomName = () => C.names.sei[Math.floor(Math.random() * C.names.sei.length)] + " " + C.names.mei[Math.floor(Math.random() * C.names.mei.length)];
  function start() {
    // 名前が空欄なら、ランダムに作る
    const name = ($("#nm").value.trim() || randomName()).slice(0, 10);
    L = E.newLife(part, name, region, $("#bandName").value.trim().slice(0, 16));
    L.hard = hardOn;
    document.body.classList.toggle("hard", L.hard);
    $("#hardBadge").hidden = !L.hard;
    $("#log").innerHTML = "";
    buildReels(); paintHud(); marq(C.startText);
    log("入部前", `${C.regions[region].name}の${C.parts[part].name}として生きると決めた。素質と成長型はまだ誰も知らない`);
    show("play"); S.good(); $("#spin").disabled = false;
  }
  function copyText(t) {
    const fb = () => { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) {} ta.remove(); return ok; };
    try { if (navigator.clipboard) return navigator.clipboard.writeText(t).then(() => true, () => fb()); } catch (e) {}
    return Promise.resolve(fb());
  }

  /* =================== ボタン =================== */
  // どのボタンを押しても「チャリーン」（回すボタンは専用の音）
  document.addEventListener("pointerdown", (e) => { const b = e.target.closest("button, a.btn"); if (b && b.id !== "spin" && !b.disabled) S.btn(); });
  $("#parts").addEventListener("click", (e) => { const b = e.target.closest(".part"); if (!b) return; part = +b.dataset.i; renderParts(); });
  document.querySelectorAll(".zukan-open").forEach((b) => b.addEventListener("click", openZukan));
  // 遊び方・ルール（index.html の <template id="rulesTpl"> の中身を出す）
  function openRules() { if (!busy) modal($("#rulesTpl").innerHTML); }
  document.querySelectorAll(".rules-open").forEach((b) => b.addEventListener("click", openRules));
  $("#modes").addEventListener("click", (e) => { const b = e.target.closest(".mode:not([disabled])"); if (!b) return; hardOn = b.dataset.m === "1"; renderModes(); });
  $("#regions").addEventListener("click", (e) => { const b = e.target.closest(".region"); if (!b) return; region = +b.dataset.i; renderRegions(); });
  $("#go").addEventListener("click", start);
  $("#spin").addEventListener("click", spinTurn);
  $("#again").addEventListener("click", () => { L = null; document.body.classList.remove("hard"); renderModes(); show("start"); });
  /* =================== 図鑑（このブラウザに記録が残る） =================== */
  const ZK_KEY = "acaslot-zukan";
  function zkLoad() { try { return JSON.parse(localStorage.getItem(ZK_KEY)) || {}; } catch (e) { return {}; } }
  function zkSave(z) { try { localStorage.setItem(ZK_KEY, JSON.stringify(z)); } catch (e) {} }
  // 図鑑の項目（カテゴリ → 項目。hint はまだ見つけていないときに出るヒント）
  function zkCatalog() {
    const T = C.titles, cn = C.contests;
    return [
      { cat: "称号", items: [
        { id: "t_triple", name: T.triple, hint: "3大会すべてで優勝" },
        { id: "t_pro", name: T.pro, hint: "社会人で頂点へ" },
        { id: "t_multi", name: T.multi, hint: "2つの大会で優勝" },
        { id: "t_champ_agp", name: T.champ.replace("{大会}", cn.agp.name), hint: cn.agp.name + "で優勝" },
        { id: "t_champ_aks", name: T.champ.replace("{大会}", cn.aks.name), hint: cn.aks.name + "で優勝" },
        { id: "t_champ_jaf", name: T.champ.replace("{大会}", cn.jaf.name), hint: cn.jaf.name + "で優勝" },
        { id: "t_freeze", name: T.freeze, hint: "めったに起きないあの演出" },
        { id: "t_prize", name: T.prize, hint: "本選で入賞" },
        { id: "t_sRank", name: T.sRank.replace("{能力}", "○○").replace("{パート}", ""), hint: "能力をSランクに" },
        { id: "t_shakai", name: T.shakai, hint: "社会人でも歌い続ける" },
        { id: "t_honsen", name: T.honsen, hint: "本選に出場" },
        { id: "t_face", name: T.face, hint: "同期の上位2割で卒業" },
        { id: "t_quit_1", name: T.quit.replace("{時期}", "1年の冬"), hint: "1年でサークルを…" },
        { id: "t_quit_2", name: T.quit.replace("{時期}", "2年の冬"), hint: "2年でサークルを…" },
        { id: "t_quit_3", name: T.quit.replace("{時期}", "3年の冬"), hint: "3年でサークルを…" },
        { id: "t_retire", name: T.retire, hint: "4年間を走りきる" },
      ] },
      { cat: "素質", items: C.talent.names.map((n, i) => ({ id: "tal" + i, name: n, hint: "素質はランダム" })) },
      { cat: "成長型", items: C.growthTypes.names.map((n, i) => ({ id: "gt" + i, name: n, hint: "成長型はランダム" })) },
      { cat: "パート", items: C.parts.map((p, i) => ({ id: "part" + i, name: p.name, hint: "このパートで遊ぶ", open: true })) },
      { cat: "地方", items: C.regions.map((g, i) => ({ id: "reg" + i, name: g.name, hint: "この地方で遊ぶ", open: true })) },
      { cat: "できごと", items: [
        { id: "e_freeze", name: "フリーズ", hint: "6本とも…？" },
        { id: "e_bloom", name: "全開花", hint: "6本とも赤以上" },
        { id: "e_rush", name: C.rush.name, hint: "成長型によって入りやすい時期がある" },
        { id: "e_revive0", name: "＋0から復活", hint: "虹が…いったん消える？" },
        { id: "e_revive", name: "リーチからの復活", hint: "ハズレに見えても終わりじゃない" },
        { id: "e_revival", name: "敗者復活", hint: "2次予選で負けたあとに" },
        { id: "e_revivalFail", name: "敗者復活ならず", hint: "ルーレットがそろわない" },
        { id: "e_inkare", name: C.gachi.name + "加入", hint: "2・3年の冬に上位15%なら" },
        { id: "e_bands5", name: "5バンド掛け持ち", hint: "バンドを上限まで" },
        { id: "e_shakai", name: "社会人アカペラー", hint: "卒業後も続ける" },
        { id: "e_pro", name: "プロデビュー", hint: "社会人3年目に…" },
        { id: "e_triple", name: "三冠達成", hint: "このゲームのゴール" },
      ] },
    ];
  }
  // ハードモード専用の図鑑（コンプリートの判定には入らない）
  function zkHardCatalog() {
    const P = C.hard.titlePrefix;
    return { cat: C.hard.name, items: [
      { id: "h_play", name: "ハードに挑んだ", hint: "ハードモードで遊ぶ" },
      { id: "h_grad", name: "ハードで卒業", hint: "ハードで4年間を走りきる" },
      { id: "h_honsen", name: "ハードで本選", hint: "ハードで本選に出場" },
      { id: "h_champ", name: "ハードで優勝", hint: "ハードで大会に優勝" },
      { id: "h_triple", name: P + C.titles.triple, hint: "ハードで三冠" },
    ] };
  }
  function zkComplete() {
    const seen = zkLoad().seen || {};
    return zkCatalog().every((g) => g.items.every((it) => seen[it.id]));
  }
  // 1回の人生で見つけたものを記録して、新しく増えたものを返す
  function zukanRecord(L, r) {
    const z = zkLoad(), seen = z.seen || {}, c = L.counts, add = [];
    const won = ["agp", "aks", "jaf"].filter((k) => L.best[k] === 4).length;
    const got = ["t_" + r.key, "tal" + L.talent, "gt" + L.gtype, "part" + L.part, "reg" + L.region];
    if (c.freeze) got.push("e_freeze");
    if (c.bloom) got.push("e_bloom");
    if (c.rush) got.push("e_rush");
    if (c.revive) got.push("e_revive0");
    if (c.fakeRevive) got.push("e_revive");
    if (c.revival) got.push("e_revival");
    if (c.revivalFail) got.push("e_revivalFail");
    if (L.mode === "gachi") got.push("e_inkare");
    if (L.maxBands >= 5 || L.bands.length >= 5) got.push("e_bands5");
    if (L.shakai) got.push("e_shakai");
    if (L.pro) got.push("e_pro");
    if (won === 3) got.push("e_triple");
    if (L.hard) {
      got.push("h_play");
      if (!L.quit) got.push("h_grad");
      const hb = Math.max(L.best.agp, L.best.aks, L.best.jaf);
      if (hb >= 2) got.push("h_honsen");
      if (hb >= 4) got.push("h_champ");
      if (won === 3) got.push("h_triple");
    }
    const wasComplete = zkComplete();
    const names = {};
    zkCatalog().forEach((g) => g.items.forEach((it) => (names[it.id] = it.name)));
    zkHardCatalog().items.forEach((it) => (names[it.id] = it.name));
    got.forEach((id) => { if (names[id] && !seen[id]) { seen[id] = Date.now(); add.push(names[id]); } });
    z.seen = seen;
    z.plays = (z.plays || 0) + 1;
    z.bestTotal = Math.max(z.bestTotal || 0, E.total(L));
    z.bestRank = Math.min(z.bestRank || Infinity, E.rank(L));
    z.triples = (z.triples || 0) + (won === 3 ? 1 : 0);
    zkSave(z);
    const normal = zkCatalog().flatMap((g) => g.items.map((it) => it.id));
    const all = normal.length, have = normal.filter((k) => seen[k]).length;
    return { added: add, got: have, all, unlocked: !wasComplete && zkComplete() };
  }
  function openZukan() {
    const z = zkLoad(), seen = z.seen || {}, cats = zkCatalog();
    const done = zkComplete();
    let all = 0, have = 0;
    const body = cats.map((g) => {
      const n = g.items.filter((it) => seen[it.id]).length;
      all += g.items.length; have += n;
      return `<div class="zk-cat"><h4>${esc(g.cat)} <small>${n} / ${g.items.length}</small></h4><div class="zk-grid">${g.items.map((it) => seen[it.id]
        ? `<div class="zk got"><b>${esc(it.name)}</b></div>`
        : `<div class="zk"><b>${it.open ? esc(it.name) : "？？？"}</b><small>${esc(it.hint)}</small></div>`).join("")}</div></div>`;
    }).join("");
    const pct = all ? Math.round((have / all) * 100) : 0;
    const hc = zkHardCatalog(), hn = hc.items.filter((it) => seen[it.id]).length;
    const hardBlock = true
      ? `<div class="zk-cat hard"><h4>${esc(hc.cat)} <small>${hn} / ${hc.items.length}</small></h4><div class="zk-grid">${hc.items.map((it) => seen[it.id] ? `<div class="zk got"><b>${esc(it.name)}</b></div>` : `<div class="zk"><b>？？？</b><small>${esc(it.hint)}</small></div>`).join("")}</div></div>`
      : `<p class="zk-lock">すべて集めると、何かが起きる…</p>`;
    modal(`<p>アカペラ人生スロット</p><h2>図鑑</h2>
      <div class="zk-bar"><i style="width:${pct}%"></i><span>${have} / ${all}（${pct}%）</span></div>
      <div class="zk-rec"><span>遊んだ回数 <b>${z.plays || 0}</b></span><span>最高総合 <b>${z.bestTotal || "-"}</b></span><span>最高全国順位 <b>${z.bestRank && isFinite(z.bestRank) ? z.bestRank.toLocaleString() + "位" : "-"}</b></span><span>三冠 <b>${z.triples || 0}回</b></span></div>
      ${body}${hardBlock}<button class="btn" data-v="1" type="button">閉じる</button>`);
  }

  /* シェア：テンプレートを選ぶ → 文を確認・手直し → コピー／X／LINE */
  function fillTemplate(text) { return text.replace(/\{([^{}]+)\}/g, (m, k) => (L.shareVars[k] != null ? String(L.shareVars[k]) : m)); }
  function renderShare(sel) {
    $("#tpls").hidden = C.shareTemplates.length < 2; // テンプレートが1つなら選ぶボタンは出さない
    $("#tpls").innerHTML = C.shareTemplates.map((t, i) => `<button type="button" class="tpl" data-i="${i}" aria-pressed="${i === sel}">${esc(t.name)}</button>`).join("");
    $("#shareText").value = fillTemplate(C.shareTemplates[sel].text);
    updateShare();
  }
  function updateShare() {
    const t = $("#shareText").value;
    L.share = t;
    $("#xshare").href = "https://twitter.com/intent/tweet?text=" + encodeURIComponent(t);
    $("#lineshare").href = "https://line.me/R/share?text=" + encodeURIComponent(t);
    // X の文字数（日本語などは2、英数字は1で数える。URLは23）
    let n = 0;
    [...t.replace(/https?:\/\/\S+/g, () => { n += 23; return ""; })].forEach((ch) => (n += ch.codePointAt(0) < 0x1100 ? 1 : 2));
    const c = $("#shareCount");
    c.textContent = `Xの文字数：${n} / 280`;
    c.classList.toggle("over", n > 280);
  }
  $("#tpls").addEventListener("click", (e) => { const b = e.target.closest(".tpl"); if (b) renderShare(+b.dataset.i); });
  $("#shareText").addEventListener("input", updateShare);
  $("#copy").addEventListener("click", (e) => { const b = e.currentTarget; copyText($("#shareText").value).then((ok) => { b.textContent = ok ? "コピーしました" : "コピーできませんでした"; setTimeout(() => (b.textContent = "コピー"), 1800); }); });
  $("#snd").addEventListener("click", (e) => { sound = !sound; if (!sound) S.jaraStop(); e.currentTarget.setAttribute("aria-pressed", sound); });
  $("#fast").addEventListener("click", (e) => { fast = !fast; e.currentTarget.setAttribute("aria-pressed", fast); });
  $("#goalText").textContent = C.goalText;
  document.querySelectorAll(".cohort").forEach((el) => (el.textContent = C.cohort.toLocaleString()));
  E.buildTable();
  bulbs();
  renderParts();
  renderRegions();
  renderModes();
  // 初めて開いた人には、ルールを一度だけ自動で見せる
  try { if (!localStorage.getItem("acaslot-rules")) { localStorage.setItem("acaslot-rules", "1"); setTimeout(openRules, 600); } } catch (e) {}
})();
