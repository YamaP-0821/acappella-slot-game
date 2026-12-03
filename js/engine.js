/* =========================================================
   計算部分（抽選・順位・大会・退部など）
   数字を変えたいときは settings.html を書きかえてください
   ========================================================= */
var E = (function () {
  const C = CONFIG;
  const TURNS = 19; // 大学16季節 ＋ 社会人3年
  const SEASON = ["春", "夏", "秋", "冬"];

  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) * 1.41; };
  const invPhi = (p) => { p = clamp(p, 0.001, 0.999); return 4.91 * (Math.pow(p, 0.14) - Math.pow(1 - p, 0.14)); };
  function pickW(w) {
    let s = 0;
    for (const x of w) s += x;
    let r = Math.random() * s;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
    return w.length - 1;
  }

  const gradeOf = (v) => C.grades.find((g) => v >= g[0]);
  const total = (L) => L.vals.reduce((a, b) => a + b, 0);
  const bandName = () => pick(C.bandWordsA) + " " + pick(C.bandWordsB);
  const label = (t) => (t < 16 ? `大学${Math.floor(t / 4) + 1}年 ${SEASON[t % 4]}` : `社会人${t - 15}年目`);

  /* ---- 新しい人生 ---- */
  function newLife(part, name, region = 0, firstBand = "") {
    const good = rnd(0, 5), bad = (good + rnd(1, 5)) % 6, band = firstBand || bandName();
    return {
      part, P: C.parts[part], name, region, bands: [band],
      vals: [0, 1, 2, 3, 4, 5].map(() => rnd(C.reel.startMin, C.reel.startMax)),
      good, bad, talent: pickW(C.talent.p), gtype: pickW(C.growthTypes.p),
      turn: 0, rush: 0, mode: "naka", band, lamps: [], rushT: [], role: 0,
      best: { agp: -1, aks: -1, jaf: -1 }, yearBest: -1,
      quit: null, shakai: false, pro: false, end: 16, done: false,
      counts: { gold: 0, rainbow: 0, rush: 0, revive: 0, freeze: 0, bloom: 0 },
    };
  }

  /* ---- 1季節ぶんの抽選 ---- */
  function growMul(L) {
    const t = L.turn;
    return C.talent.mul[L.talent] * C.stageMul[t] * (L.mode === "gachi" ? C.gachi.growMul : 1) * (L.rush ? C.rush.mul : 1) * (L.hard ? C.hard.growMul : 1);
  }
  function rollTurn(L) {
    let rush = null;
    if (L.rush > 0) {
      if (L.rush < C.rush.maxSeasons && Math.random() < C.rush.keepP) { L.rush++; rush = "keep"; }
      else { L.rush = 0; rush = "end"; }
    }
    if (L.rush === 0 && rush !== "end" && Math.random() < C.growthTypes.rushIn[L.gtype][L.turn]) { L.rush = 1; rush = "in"; }
    const m = growMul(L), freeze = Math.random() < C.freezeP, R = C.reel;
    let tiers = L.vals.map((v, i) => {
      const mm = m * (i === L.good ? R.goodMul : i === L.bad ? R.badMul : 1) * (v >= 85 ? 0.6 : v >= 70 ? 0.8 : 1);
      return pickW(R.weights.map((w, k) => w * Math.pow(mm, k)));
    });
    if (freeze) tiers = tiers.map(() => 6);
    const revive = !freeze && Math.random() < C.reviveP ? tiers.indexOf(6) : -1;
    const gains = tiers.map((t, i) => Math.max(0, Math.min(100 - L.vals[i], freeze ? 15 : rnd(R.min[t], R.max[t]))));
    return { tiers, gains, rush, freeze, revive, best: Math.max(...tiers), bloom: !freeze && tiers.every((t) => t >= 4) };
  }
  // 予告の強さ（ガセもある）
  function yokoku(o) {
    const b = o.best, r = Math.random();
    if (b === 6) return 6;
    if (b === 5) return r < 0.6 ? 5 : r < 0.75 ? 4 : 0;
    if (b === 4) return r < 0.35 ? 4 : r < 0.5 ? 3 : 0;
    if (b === 3) return r < 0.15 ? 3 : r < 0.25 ? 2 : 0;
    return r < 0.015 ? 4 : r < 0.05 ? 2 : 0; // ガセ予告
  }
  function apply(L, o) {
    for (let i = 0; i < 6; i++) L.vals[i] = clamp(L.vals[i] + o.gains[i], 0, 100);
    L.lamps[L.turn] = o.best;
    L.rushT[L.turn] = L.rush > 0;
    const c = L.counts;
    o.tiers.forEach((t) => { if (t === 5) c.gold++; if (t === 6) c.rainbow++; });
    if (o.rush === "in") c.rush++;
    if (o.revive >= 0) c.revive++;
    if (o.freeze) c.freeze++;
    if (o.bloom) c.bloom++;
    L.turn++;
  }

  /* ---- 同期の分布（起動時に同期の人数ぶん回して作る） ---- */
  let TABLE = null;
  function buildTable() {
    const cols = [...Array(TURNS)].map(() => []);
    for (let k = 0; k < C.cohort; k++) {
      const L = newLife(k % C.parts.length, "");
      for (let t = 0; t < TURNS; t++) {
        if ((t === 8 && Math.random() < 0.1) || (t === 12 && Math.random() < 0.05)) L.mode = "gachi";
        apply(L, rollTurn(L));
        cols[t].push(total(L));
      }
    }
    cols.forEach((c) => c.sort((a, b) => a - b));
    TABLE = cols;
  }
  function percentile(L) {
    if (L.turn === 0) return 0.5;
    const c = TABLE[clamp(L.turn - 1, 0, TURNS - 1)], v = total(L);
    let lo = 0, hi = c.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < v) lo = m + 1; else hi = m; }
    let lo2 = lo;
    while (lo2 < c.length && c[lo2] === v) lo2++;
    return (lo + lo2) / 2 / c.length;
  }
  // 全国順位と地方順位（地方の中でも同じ分布と考えて、地方の人数で数える）
  const rank = (L) => clamp(Math.round((1 - percentile(L)) * C.cohort), 1, C.cohort);
  const regionN = (L) => C.regions[L.region].n;
  const rankRegion = (L) => clamp(Math.round((1 - percentile(L)) * regionN(L)), 1, regionN(L));

  /* ---- 立場：最初の季節は見習い、そのあとはバンドの数で決まる ---- */
  function calcRole(L) {
    if (L.turn <= 2) return 0;
    return Math.min(C.roles.length - 1, L.bands.length);
  }
  /* ---- 新しいバンドからの誘い（上限まで） ---- */
  function tryJoin(L, best) {
    const B = C.bands;
    if (L.bands.length >= B.max) return null;
    const p = percentile(L);
    let prob = B.base + B.perRank * p * p + (best >= 5 ? B.hitBonus : 0) + (best >= 6 ? B.hitBonus : 0);
    if (L.turn > 16) prob *= B.shakaiMul;
    if (L.hard) prob *= C.hard.bandMul;
    if (Math.random() >= prob) return null;
    let name;
    do { name = bandName(); } while (L.bands.includes(name));
    L.bands.push(name);
    return name;
  }

  /* ---- 大会：チームの強さと相手の強さで1ラウンドずつ ---- */
  function contest(L, key) {
    const c = C.contests[key], y = L.turn > 16 ? 3 : Math.floor((L.turn - 1) / 4);
    if (L.mode === "naka" && Math.random() < C.naka.skipP) return { skip: true, c };
    // チームの強さ：同期の中での位置＋バンドの数＋インカレ−学年の若さ＋運
    const th = invPhi(percentile(L)) + C.bands.contestBonus[Math.min(L.bands.length, 5) - 1] + (L.mode === "gachi" ? C.gachi.teamBonus : 0) - (3 - y) * 0.35 + gauss() * (C.contestNoise != null ? C.contestNoise : 0.45) - (L.hard ? C.hard.contestPlus : 0);
    const slope = C.contestSlope || 1.7; // 大きいほど実力どおりの結果になりやすい
    const rounds = [], pass = (k) => Math.random() < sigmoid(slope * (th - c.opp[k]));
    let pl = 0;
    // 動画1次予選 → 地域2次予選（負けたらそこで終わり）
    for (let r = 0; r < 2; r++) {
      const win = pass(r);
      rounds.push({ n: C.rounds[r], win, txt: win ? "通過" : "敗退" });
      if (!win) {
        // 2次予選で負けたとき、一定の確率で敗者復活戦（ルーレット）へ。そろえば本選出場
        if (r === 1 && c.revival && Math.random() < C.revival.p) {
          const ok = Math.random() < C.revival.win;
          rounds.push({ n: C.revival.name, win: ok, txt: ok ? "復活" : "敗退", revival: true });
          if (ok) { pl = 2; L.counts.revival = (L.counts.revival || 0) + 1; }
          else L.counts.revivalFail = (L.counts.revivalFail || 0) + 1;
        }
        break;
      }
      pl = r + 1;
    }
    // 本選：出場 → 入賞 → 優勝
    if (pl === 2) {
      if (pass(2)) { pl = 3; if (pass(3)) pl = 4; }
      rounds.push({ n: C.rounds[2], win: pl >= 3, txt: pl === 4 ? "優勝" : pl === 3 ? "入賞" : "出場" });
    }
    L.best[key] = Math.max(L.best[key], pl);
    L.yearBest = Math.max(L.yearBest, pl);
    return { c, rounds, pl, place: C.places[pl] };
  }

  /* ---- 退部・社会人・プロ ---- */
  function quitP(L) {
    const y = Math.floor((L.turn - 1) / 4), p = percentile(L);
    return clamp((C.quit.base[y] * (1.5 - p) - (L.yearBest >= 2 ? 0.05 : 0) - (L.mode === "naka" ? 0.03 : 0)) * (L.hard ? C.hard.quitMul : 1), C.quit.min, C.quit.max);
  }
  function shakaiP(L) {
    const S = C.shakai, b = Math.max(L.best.agp, L.best.aks, L.best.jaf);
    return clamp(S.base + S.perRank * percentile(L) + (b >= 3 ? S.prizeBonus : 0) + (L.mode === "naka" ? S.nakaBonus : 0), S.min, S.max);
  }
  function proP(L) {
    const p = percentile(L);
    for (const [line, prob] of C.pro) if (p >= line) return prob;
    return 0;
  }

  /* ---- 結果の称号 ---- */
  function result(L) {
    const T = C.titles, b = L.best, best = Math.max(b.agp, b.aks, b.jaf);
    const won = ["agp", "aks", "jaf"].filter((k) => b[k] === 4);
    const top = Math.max(...L.vals), ti = L.vals.indexOf(top);
    let tier, title, key;
    // ゴール：3大会すべてで優勝（三冠）がいちばん上
    // key は図鑑で使う名前
    if (won.length >= 3) { tier = "ur"; title = T.triple; key = "triple"; }
    else if (L.pro) { tier = "ur"; title = T.pro; key = "pro"; }
    else if (won.length >= 2) { tier = "ssr"; title = T.multi; key = "multi"; }
    else if (won.length) { tier = "ssr"; title = T.champ.replace("{大会}", C.contests[won[0]].name); key = "champ_" + won[0]; }
    else if (L.counts.freeze) { tier = "ssr"; title = T.freeze; key = "freeze"; }
    else if (best === 3) { tier = "sr"; title = T.prize; key = "prize"; }
    else if (top >= 90) { tier = "sr"; title = T.sRank.replace("{能力}", L.P.stats[ti]).replace("{パート}", L.P.name); key = "sRank"; }
    else if (L.shakai) { tier = "r"; title = T.shakai; key = "shakai"; }
    else if (best === 2) { tier = "r"; title = T.honsen; key = "honsen"; }
    else if (!L.quit && percentile(L) >= 0.8) { tier = "r"; title = T.face; key = "face"; }
    else if (L.quit) { tier = "n"; title = T.quit.replace("{時期}", L.quit.replace("大学", "")); key = "quit_" + L.quit.replace(/\D/g, ""); }
    else { tier = "n"; title = T.retire; key = "retire"; }
    if (L.hard) title = C.hard.titlePrefix + title; // ハードモードは称号に「真・」
    const career = L.quit ? `大学1年春〜${L.quit}` : L.shakai ? "大学4年間＋社会人3年" : "大学4年間";
    return { tier, title, career, key };
  }

  return { TURNS, gradeOf, total, bandName, label, newLife, rollTurn, yokoku, apply, buildTable, percentile, rank, rankRegion, regionN, calcRole, tryJoin, contest, quitP, shakaiP, proP, result };
})();
