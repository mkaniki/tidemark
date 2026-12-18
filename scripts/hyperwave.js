// HYPERWAVE · Elliott Wave + Fibonacci (hyperflowtrading.io method, plus your divergence / swing / bounce rules)
// Counts waves at three sizes (long-term, short-term, bounce), projects the site's Fibonacci targets, and trades
// the site's three setups: end of wave 2, end of wave 4, end of an A-B-C correction (and triangles).
// Added from your notes: AO(5,34) + RSI(14) divergence, wave-5 reversal trades (4-point checklist),
// pivot + ATR + 23.6% Fib swing detection, bounces only with a change of character plus HTF level or AO/hidden-divergence evidence.
// It LEARNS as it runs through history: every call is tracked to its target or stop, the guideline weights and
// target odds update, and after 30 trades per setup only calls with a positive learned expected R are taken.
// Same logic as the HyperWave Python package. Any timeframe; BTC tests below used Binance BTCUSDT with Bitunix costs.
// REAL-DATA RESULT (Aug 2017 - Nov 2026, after costs): roughly breakeven on 1D, 4H and 1H. No setup was positive in
// all of 2018-19, 2020-23 and 2024-26. Use it to read the wave count and levels, not as a proven strategy.
// Draws a PROJECTED PATH (magenta) from the current count: where the next waves may go, from the site's ratios,
// timed in proportion to the count's earlier legs. Grey = the alternate count's path. Both are scenarios, not promises.
// Not part of the cloud alert bot. Alerts only fire in the app if you arm them.
strategy('HyperWave · Elliott Wave', { capital: 10000 })

const P = {
  show:    input('Show waves for', 'Short-term', { options: ['Long-term', 'Short-term', 'Bounce'] }),
  showAlt: input('Also project the alternate count', true),
  useL:    input('Trade long-term calls', true),
  useS:    input('Trade short-term calls', true),
  useB:    input('Trade bounces', true),
  w5:      input('Trade wave-5 reversals (your divergence plan)', true),
  risk:    input('Risk per trade % of balance', 1),
  maxLev:  input('Max position per part (x balance)', 10),
  scale:   input('Wave size scale (1 = default, bigger = fewer, larger waves)', 1),
  minConf: input('Min confidence while learning (0-1)', 0.55),
  minRR:   input('Min reward:risk to the target', 1.5),
  minEV:   input('Min learned expected R once trained', 0.1),
  warm:    input('Trades per setup before the learned model decides', 30),
  feePct:  input('Fee % per side', 0.06),
  slipPct: input('Slippage % per side', 0.02),
  funding: input('Funding % per 8h', 0.01),
  balance: input('Bitunix futures balance for alert sizing (USDT, 0 = off)', 0),
  exLev:   input('Bitunix leverage setting', 85),
  qtyDec:  input('BTC quantity decimals', 4),
  from:    input('Backtest from (YYYY-MM-DD, blank = all)', ''),
  to:      input('Backtest to (YYYY-MM-DD, blank = now)', ''),
  debug:   input('Log learning summary', false),
}
const n = close.length, O = open, H = high, L = low, Cl = close, V = volume
const sgn = x => x > 0 ? 1 : x < 0 ? -1 : 0

// ===================== site constants (config.py) =====================
const WAVE2_RETRACE = [[0.5, 3], [0.618, 3], [0.786, 1.5], [0.382, 1]]
const WAVE3_EXT = [[1.618, 3], [2.618, 1.5], [4.236, 0.5], [1.0, 1]]
const WAVE4_RETRACE = [[0.382, 3], [0.5, 1.5], [0.236, 1], [0.618, 0.5]]
const WAVE5_OF_W1 = [[1.0, 3], [0.618, 1.5]]
const WAVE5_OF_W1_TO_W3 = [[0.382, 1], [0.618, 1], [1.618, 0.5]]
const DIAG = [0.66, 0.81]
const ZIGZAG_C_OF_A = [[1.0, 3], [0.618, 1], [1.618, 1]]
const FLAT_B = [0.90, 1.38], FLAT_C = [1.0, 1.65]
const FLAT_C_OF_A = [[1.0, 2], [1.618, 2], [2.618, 0.3]]
const TRI_ALT = 0.618, ETRI_ALT = 1.618, ETRI_RETR = [1.05, 1.25]
const DEG = [
  { name: 'long_term',  atr: 9.0 * P.scale, trig: 2.0 * P.scale,  conf: 1.5,  bars: 3, retr: 0.236, hold: 400 },
  { name: 'short_term', atr: 4.5 * P.scale, trig: 1.25 * P.scale, conf: 1.5,  bars: 3, retr: 0.236, hold: 150 },
  { name: 'bounce',     atr: 2.0 * P.scale, trig: 0.75 * P.scale, conf: 1.5,  bars: 3, retr: 0.236, hold: 50 },
]
const MICRO = { atr: 1.0, conf: 0.75, bars: 2, retr: 0.236 }
const RSI_OB = 70, RSI_OS = 30, HTF_FIB = [0.618, 0.786], HTF_LEVEL_ATR = 0.5, AO_SHALLOW = 0.25
const FEATURES = ['fib', 'structure', 'volume', 'higher_degree', 'proportion', 'alternation', 'divergence', 'channel', 'rsi_extreme']
const PRIOR = { fib: 0.28, structure: 0.17, volume: 0.09, higher_degree: 0.14, proportion: 0.08, alternation: 0.07, divergence: 0.10, channel: 0.04, rsi_extreme: 0.03 }

// ===================== indicators (Wilder ATR/RSI, AO) =====================
const atrNow = new Array(n).fill(null), atrReady = new Array(n).fill(false), rsi = new Array(n).fill(50), ao = new Array(n).fill(0)
{ let atr = null, seed = [], ag = null, al = null, gs = [], ls = [], r = 50, med = []
  for (let i = 0; i < n; i++) {
    const pc = i ? Cl[i - 1] : null, tr = pc == null ? H[i] - L[i] : Math.max(H[i] - L[i], Math.abs(H[i] - pc), Math.abs(L[i] - pc))
    if (atr == null) { seed.push(tr); const sv = seed.reduce((a, b) => a + b, 0) / seed.length; if (seed.length >= 14) atr = sv; atrNow[i] = sv }
    else { atr = (atr * 13 + tr) / 14; atrNow[i] = atr }
    atrReady[i] = atr != null
    if (pc != null) { const ch = Cl[i] - pc, g = Math.max(ch, 0), l = Math.max(-ch, 0)
      if (ag == null) { gs.push(g); ls.push(l); if (gs.length >= 14) { ag = gs.reduce((a, b) => a + b, 0) / 14; al = ls.reduce((a, b) => a + b, 0) / 14 } }
      else { ag = (ag * 13 + g) / 14; al = (al * 13 + l) / 14 }
      if (ag != null) r = al === 0 ? 100 : 100 - 100 / (1 + ag / al) }
    rsi[i] = r
    med.push((H[i] + L[i]) / 2); if (med.length > 34) med.shift()
    if (med.length >= 34) { let f = 0, s = 0; for (let k = 0; k < 34; k++) { s += med[k]; if (k >= 29) f += med[k] } ao[i] = f / 5 - s / 34 } else ao[i] = i ? ao[i - 1] : 0
  } }
const cumV = [0]; for (let i = 0; i < n; i++) cumV.push(cumV[i] + (V[i] || 0))
const hasVol = V.some(v => v > 0)

// ===================== swings: pivot + ATR + Fib zigzag (swings.py) =====================
function ZZ(minLeg, confAtr, rightBars, minRetr) {
  const z = { piv: [], dir: 0, ext: null, exti: -1, opp: null, oppi: -1, hi: null, lo: null, hii: -1, loi: -1 }
  const start = (d, i) => { z.dir = d; if (d === 1) { z.ext = H[i]; z.opp = L[i] } else { z.ext = L[i]; z.opp = H[i] } z.exti = i; z.oppi = i }
  z.update = (i, atr) => {
    if (atr == null || atr <= 0) return
    if (z.dir === 0) {
      if (z.hi == null || H[i] > z.hi) { z.hi = H[i]; z.hii = i }
      if (z.lo == null || L[i] < z.lo) { z.lo = L[i]; z.loi = i }
      const thr = minLeg * atr
      if (H[i] - z.lo >= thr && z.loi < i) { z.piv.push({ idx: z.loi, price: z.lo, kind: -1 }); start(1, i) }
      else if (z.hi - L[i] >= thr && z.hii < i) { z.piv.push({ idx: z.hii, price: z.hi, kind: 1 }); start(-1, i) }
      return }
    const d = z.dir, last = z.piv[z.piv.length - 1], extNow = d === 1 ? H[i] : L[i], oppNow = d === 1 ? L[i] : H[i]
    if (d * (oppNow - last.price) < 0) { z.piv[z.piv.length - 1] = { idx: i, price: oppNow, kind: -d }; start(d, i); return }
    if (d * (extNow - z.ext) > 0) { z.ext = extNow; z.exti = i; z.opp = oppNow; z.oppi = i }
    else if (d * (z.opp - oppNow) > 0) { z.opp = oppNow; z.oppi = i }
    const leg = Math.abs(z.ext - last.price), pull = Math.abs(z.ext - z.opp)
    if (i - z.exti >= rightBars && leg >= minLeg * atr && pull >= confAtr * atr && pull >= minRetr * leg) {
      z.piv.push({ idx: z.exti, price: z.ext, kind: d })
      const op = z.opp, oi = z.oppi; z.dir = -d; z.ext = op; z.exti = oi; z.opp = d === 1 ? H[i] : L[i]; z.oppi = i }
  }
  z.tent = () => z.dir === 0 || z.ext == null ? null : { idx: z.exti, price: z.ext, kind: z.dir, tent: true }
  return z
}
const zz = DEG.map(d => ZZ(d.atr, d.conf, d.bars, d.retr)), micro = ZZ(MICRO.atr, MICRO.conf, MICRO.bars, MICRO.retr)
const countBefore = (pv, idx) => { let lo = 0, hi = pv.length; while (lo < hi) { const m = (lo + hi) >> 1; if (pv[m].idx < idx) lo = m + 1; else hi = m } return lo } // pivots with idx < idx

// ===================== learner (learner.py) =====================
const LR = { w: {}, n: {}, th: {}, tolErr: [] }
const sig_ = z => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))))
const priorScore = f => FEATURES.reduce((a, k) => a + PRIOR[k] * (f[k] ?? 0.5), 0)
const W = key => { if (!LR.w[key]) { LR.w[key] = { bias: -2 }; for (const k of FEATURES) LR.w[key][k] = 4 * PRIOR[k] } return LR.w[key] }
const modelScore = (setup, deg, f) => { const w = W(setup + '|' + deg); let z = w.bias; for (const k of FEATURES) z += (w[k] ?? 4 * PRIOR[k]) * (f[k] ?? 0.5); return sig_(z) }
const nOf = (setup, deg) => LR.n[setup + '|' + deg] || 0
const confidence = (setup, deg, f) => { const nn = nOf(setup, deg), k = P.warm; return (k * priorScore(f) + nn * modelScore(setup, deg, f)) / (k + nn) }
function learn(setup, deg, f, won) { const key = setup + '|' + deg, w = W(key), p = modelScore(setup, deg, f), g = (won ? 1 : 0) - p
  for (const k of FEATURES) { if (w[k] == null) w[k] = 4 * PRIOR[k]; w[k] += 0.05 * (g * (f[k] ?? 0.5) - 1e-3 * w[k]) } w.bias += 0.05 * g; LR.n[key] = (LR.n[key] || 0) + 1 }
const targetProb = (key, deg, prior) => { const r = LR.th[key + '|' + deg] || [0, 0], a = 1 + prior; return (r[0] + a) / (r[1] + a + 2) }
const learnTarget = (key, deg, hit) => { const k = key + '|' + deg, r = LR.th[k] || (LR.th[k] = [0, 0]); r[0] += hit ? 1 : 0; r[1] += 1 }
const tolerance = () => { if (LR.tolErr.length < 20) return 0.12; const s = [...LR.tolErr].sort((a, b) => a - b); return Math.max(0.05, Math.min(0.30, 1.5 * s[s.length >> 1])) }

// ===================== pattern helpers (patterns.py) =====================
function levelFit(x, levels, tol) { let best = 0, lvl = null; for (const [l] of levels) { const s = Math.exp(-0.5 * ((x - l) / (tol * l)) ** 2); if (s > best) { best = s; lvl = l } } return [best, lvl] }
const kindsOk = (pts, k) => { for (const p of pts) { if (p.kind !== k) return false; k = -k } return true }
const proportion = ds => { const d = ds.map(x => Math.max(1, x)), r = Math.max(...d) / Math.min(...d); return r <= 5 ? 1 : Math.max(0, 1 - (r - 5) / 10) }
function subwaves(k, a, b) { if (k + 1 >= zz.length) return null; const pv = zz[k + 1].piv; return Math.max(0, countBefore(pv, b) - countBefore(pv, a + 1)) + 1 }
function structure(k, segs) { const sc = []
  for (const [a, b, want] of segs) { const nn = subwaves(k, a, b); if (nn == null) continue
    if (nn === want) sc.push(1); else if (want === 5 && nn >= 5 && nn % 2 === 1) sc.push(0.8); else if (want === 3 && [3, 7, 11].includes(nn)) sc.push(0.7); else if (nn === 1) sc.push(0.5); else sc.push(0.2) }
  return sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : 0.5 }
function higherTrend(k, idx) { if (k === 0) return 0; const pv = zz[k - 1].piv, m = countBefore(pv, idx + 1), hs = [], ls = []
  for (let j = m - 1; j >= 0 && (hs.length < 2 || ls.length < 2); j--) { const p = pv[j]; if (p.kind === 1 && hs.length < 2) hs.unshift(p.price); else if (p.kind === -1 && ls.length < 2) ls.unshift(p.price) }
  if (hs.length < 2 || ls.length < 2) return 0; if (hs[1] > hs[0] && ls[1] > ls[0]) return 1; if (hs[1] < hs[0] && ls[1] < ls[0]) return -1; return 0 }
const hdScore = (k, idx, d) => { const t = higherTrend(k, idx); return t === 0 ? 0.5 : t === d ? 1 : 0.15 }
const avgVol = (a, b) => { if (a > b) [a, b] = [b, a]; return (cumV[b + 1] - cumV[a]) / Math.max(1, b - a + 1) }
function volLighter(a1, b1, a2, b2) { if (!hasVol) return 0.5; const v1 = avgVol(a1, b1), v2 = avgVol(a2, b2); if (Math.max(v1, v2) <= 0) return 0.5; return 0.5 + 0.5 * Math.tanh(2 * (v2 - v1) / Math.max(v1, v2)) }
const volHeavier = (a1, b1, a2, b2) => hasVol ? 1 - volLighter(a1, b1, a2, b2) : 0.5
const extBar = (a, b, d) => { if (a > b) [a, b] = [b, a]; let m = a; for (let j = a + 1; j <= b; j++) if (d > 0 ? H[j] > H[m] : L[j] < L[m]) m = j; return m }
const aoMax = (a, b, d) => { if (a > b) [a, b] = [b, a]; let m = -Infinity; for (let j = a; j <= b; j++) m = Math.max(m, d * ao[j]); return m }
function regularDiv(so, sn, d) { const io = extBar(so[0], so[1], d), inw = extBar(sn[0], sn[1], d), po = d > 0 ? H[io] : L[io], pn = d > 0 ? H[inw] : L[inw]
  if (d * (pn - po) <= 0) return 0.5; const a0 = aoMax(so[0], so[1], d), a1 = aoMax(sn[0], sn[1], d)
  const aoS = a0 <= 0 ? 0.5 : 0.5 + 0.5 * Math.tanh(3 * (1 - a1 / a0)), rs = 0.5 + 0.5 * Math.tanh(-(d * (rsi[inw] - rsi[io])) / 10); return 0.6 * aoS + 0.4 * rs }
function hiddenDiv(io, inw, t) { const po = t > 0 ? L[io] : H[io], pn = t > 0 ? L[inw] : H[inw]; if (t * (pn - po) <= 0) return 0.5; return 0.5 + 0.5 * Math.tanh(-(t * (rsi[inw] - rsi[io])) / 10) }
const aoZeroReset = (a, b, t) => { if (a > b) [a, b] = [b, a]; for (let j = a; j <= b; j++) if (t * ao[j] < 0) return true; return false }
function aoShallow(pa, pb, ra, rb, t) { const peak = Math.max(0, aoMax(ra, rb, t)); if (peak <= 0) return false; if (pa > pb) [pa, pb] = [pb, pa]; let w = Infinity; for (let j = pa; j <= pb; j++) w = Math.min(w, t * ao[j]); return w >= -AO_SHALLOW * peak }
function rsiExtreme(a, b, d) { if (a > b) [a, b] = [b, a]; let mx = -Infinity, mn = Infinity; for (let j = a; j <= b; j++) { mx = Math.max(mx, rsi[j]); mn = Math.min(mn, rsi[j]) } return d > 0 ? (mx >= RSI_OB ? 1 : 0.3) : (mn <= RSI_OS ? 1 : 0.3) }
let NOW = 0
function rejection(ti, nd) { const atr = atrNow[NOW] || 0, ex = nd < 0 ? H[ti] : L[ti]
  for (let j = Math.max(ti, NOW - 2); j <= NOW; j++) { const r = H[j] - L[j]; if (r <= 0) continue; const body = Math.abs(Cl[j] - O[j])
    const wick = nd < 0 ? H[j] - Math.max(O[j], Cl[j]) : Math.min(O[j], Cl[j]) - L[j], near = nd < 0 ? ex - H[j] <= 0.5 * atr : L[j] - ex <= 0.5 * atr
    if (near && wick >= 0.5 * r && wick >= 2 * body) return true } return false }
function trendBreak(pa, pb, t) { if (pb.idx <= pa.idx) return false; const sl = (pb.price - pa.price) / (pb.idx - pa.idx); return t * (Cl[NOW] - (pb.price + sl * (NOW - pb.idx))) < 0 }
function choch(ti, nd) { const kind = nd > 0 ? 1 : -1, pv = micro.piv; let j = countBefore(pv, ti) - 1; while (j >= 0 && pv[j].kind !== kind) j--
  if (j < 0 || ti >= NOW) return false; const lvl = pv[j].price; for (let x = ti + 1; x <= NOW; x++) if (nd * (Cl[x] - lvl) > 0) return true; return false }
const T = (price, label, key, prior) => ({ price, label, key, prior })

// ===================== setups =====================
function wave2End(pts, k, tol) { if (pts.length < 3) return null; const [s, e1, e2] = pts.slice(-3), d = sgn(e1.price - s.price)
  if (!d || !kindsOk([s, e1, e2], -d)) return null; const w1 = Math.abs(e1.price - s.price); if (d * (e2.price - s.price) <= 0) return null
  const r2 = Math.abs(e1.price - e2.price) / w1; if (r2 < 0.2) return null
  const [fib] = levelFit(r2, WAVE2_RETRACE, tol)
  return { setup: 'wave2_end', dir: d, pattern: 'impulse', points: [s, e1, e2], labels: ['0', '1', '2'], inval: s.price,
    targets: WAVE3_EXT.map(([m, p]) => T(e2.price + d * m * w1, `W3 = ${m} x W1`, `w3:${m}`, p)),
    f: { fib, structure: structure(k, [[s.idx, e1.idx, 5], [e1.idx, e2.idx, 3]]), volume: volLighter(e1.idx, e2.idx, s.idx, e1.idx), higher_degree: hdScore(k, e2.idx, d),
      proportion: proportion([e1.idx - s.idx, e2.idx - e1.idx]), alternation: 0.5, channel: 0.5, rsi_extreme: 0.5, divergence: hiddenDiv(s.idx, e2.idx, d) }, ratios: { w2_retrace: r2 } } }

function wave4End(pts, k, tol) { if (pts.length < 5) return null; const q = pts.slice(-5), [s, e1, e2, e3, e4] = q, d = sgn(e1.price - s.price)
  if (!d || !kindsOk(q, -d)) return null; const w1 = Math.abs(e1.price - s.price), w3 = Math.abs(e3.price - e2.price)
  if (d * (e2.price - s.price) <= 0 || d * (e3.price - e1.price) <= 0) return null
  const r2 = Math.abs(e1.price - e2.price) / w1, r4 = Math.abs(e3.price - e4.price) / w3, overlap = d * (e4.price - e1.price) <= 0
  let pattern = 'impulse', inval = e1.price
  if (overlap) { if (DIAG[0] <= r2 && r2 <= DIAG[1] && DIAG[0] <= r4 && r4 <= DIAG[1] && d * (e4.price - s.price) > 0) { pattern = 'ending_diagonal'; inval = e2.price } else return null }
  let [fib4] = levelFit(r4, WAVE4_RETRACE, tol); const [fib3] = levelFit(w3 / w1, WAVE3_EXT, tol)
  if (pattern === 'ending_diagonal') fib4 = 1 - Math.min(1, Math.abs(r4 - 0.735) / 0.2)
  const w13 = Math.abs(e3.price - s.price), ext3 = w3 >= 1.5 * w1, eq13 = Math.abs(w3 / w1 - 1) < 0.15
  let t = []
  for (const [m, p] of WAVE5_OF_W1) t.push(T(e4.price + d * m * w1, `W5 = ${m} x W1`, `w5w1:${m}`, p * (ext3 && m === 1.0 ? 1.5 : 1)))
  for (const [m, p] of WAVE5_OF_W1_TO_W3) t.push(T(e4.price + d * m * w13, `W5 = ${m} x (W1..W3)`, `w5w13:${m}`, p * (eq13 && m === 1.618 ? 2 : 1)))
  let chan = 0.5
  if (e4.idx !== e2.idx) { const sl = (e4.price - e2.price) / (e4.idx - e2.idx), t5 = e4.idx + Math.max(1, e1.idx - s.idx), c = e3.price + sl * (t5 - e3.idx)
    if (d * (c - e3.price) > 0) t.push(T(c, 'Channel line (parallel from W3)', 'w5chan', 1)); chan = d * sl >= 0 ? 1 : 0.4 }
  if (w3 < w1) t = t.filter(x => Math.abs(x.price - e4.price) < w3)
  t = t.filter(x => d * (x.price - e4.price) > 0); if (!t.length) return null
  const d2 = e2.idx - e1.idx, d4 = e4.idx - e3.idx
  let alt = ((r2 >= 0.5) !== (r4 >= 0.5) || Math.max(d2, d4) > 1.8 * Math.max(1, Math.min(d2, d4))) ? 1 : 0.3; if (pattern === 'ending_diagonal') alt = 0.5
  const want = pattern === 'ending_diagonal' ? 3 : 5
  return { setup: 'wave4_end', dir: d, pattern, points: q, labels: ['0', '1', '2', '3', '4'], inval, targets: t,
    f: { fib: 0.65 * fib4 + 0.35 * fib3, structure: structure(k, [[s.idx, e1.idx, want], [e2.idx, e3.idx, want], [e3.idx, e4.idx, 3]]), volume: volHeavier(e2.idx, e3.idx, s.idx, e1.idx),
      higher_degree: hdScore(k, e4.idx, d), proportion: proportion([e1.idx - s.idx, e3.idx - e2.idx]), alternation: alt, channel: chan, rsi_extreme: 0.5, divergence: hiddenDiv(e2.idx, e4.idx, d) },
    ratios: { w2_retrace: r2, w4_retrace: r4 } } }

function correctionEnd(pts, k, tol) { if (pts.length < 5) return null; const q = pts.slice(-5), [t0, x, a, b, c] = q, d = sgn(x.price - t0.price)
  if (!d || !kindsOk(q, -d) || d * (c.price - t0.price) <= 0) return null
  const A = Math.abs(x.price - a.price), rb = Math.abs(b.price - a.price) / A, cA = Math.abs(c.price - b.price) / A, tl = Math.abs(x.price - t0.price)
  let pattern, fib, st
  if (rb >= FLAT_B[0]) { if (rb > 1.6) return null
    const bPast = d * (b.price - x.price) > 0, cPast = d * (c.price - a.price) < 0
    pattern = !bPast ? 'regular_flat' : cPast ? 'expanded_flat' : 'running_flat'
    const [fc] = levelFit(cA, FLAT_C_OF_A, tol), inR = FLAT_C[0] <= cA && cA <= FLAT_C[1], fb = FLAT_B[0] <= rb && rb <= FLAT_B[1] ? 1 : 0.4
    fib = 0.6 * Math.max(fc, inR ? 0.6 : 0) + 0.4 * fb; if (pattern === 'running_flat') fib *= 0.7
    st = structure(k, [[x.idx, a.idx, 3], [a.idx, b.idx, 3], [b.idx, c.idx, 5]]) }
  else { if (d * (c.price - a.price) >= 0) return null; pattern = 'zigzag'; [fib] = levelFit(cA, ZIGZAG_C_OF_A, tol); st = structure(k, [[x.idx, a.idx, 5], [a.idx, b.idx, 3], [b.idx, c.idx, 5]]) }
  const retr = Math.abs(x.price - c.price) / tl, [fc2] = levelFit(retr, WAVE2_RETRACE, tol)
  return { setup: 'correction_end', dir: d, pattern, points: q, labels: ['', '', 'A', 'B', 'C'], inval: t0.price, stopLevel: c.price,
    targets: WAVE3_EXT.map(([m, p]) => T(c.price + d * m * tl, `Next leg = ${m} x prior leg`, `w3:${m}`, p)),
    f: { fib: 0.6 * fib + 0.4 * fc2, structure: st, volume: volLighter(x.idx, c.idx, t0.idx, x.idx), higher_degree: hdScore(k, c.idx, d), proportion: proportion([a.idx - x.idx, c.idx - b.idx]),
      alternation: 0.5, divergence: pattern !== 'running_flat' ? regularDiv([x.idx, a.idx], [b.idx, c.idx], -d) : 0.5, channel: 0.5, rsi_extreme: rsiExtreme(b.idx, c.idx, -d) },
    ratios: { b_of_a: rb, c_of_a: cA } } }

function triangleEnd(pts, k, tol) { if (pts.length < 7) return null; const q = pts.slice(-7), [t0, x, a, b, c, dd, e] = q, d = sgn(x.price - t0.price)
  if (!d || !kindsOk(q, -d)) return null
  const lg = [Math.abs(a.price - x.price), Math.abs(b.price - a.price), Math.abs(c.price - b.price), Math.abs(dd.price - c.price), Math.abs(e.price - dd.price)]
  if (Math.min(...lg) <= 0) return null
  const contr = [0, 1, 2, 3].every(j => lg[j + 1] < lg[j]), expd = [0, 1, 2, 3].every(j => lg[j + 1] > lg[j]), rel = [lg[2] / lg[0], lg[3] / lg[1], lg[4] / lg[2]]
  let fib, width, inval, pattern
  if (contr) { fib = Math.max(...rel.map(r => levelFit(r, [[TRI_ALT, 1]], tol)[0])); width = lg[0]; inval = c.price; pattern = 'contracting_triangle' }
  else if (expd) { const fa = Math.max(...rel.map(r => levelFit(r, [[ETRI_ALT, 1]], tol)[0])), ok = [1, 2, 3].filter(j => ETRI_RETR[0] <= lg[j + 1] / lg[j] && lg[j + 1] / lg[j] <= ETRI_RETR[1]).length / 3
    fib = 0.6 * fa + 0.4 * ok; width = lg[4]; inval = e.price; pattern = 'expanding_triangle' }
  else return null
  const tl = Math.abs(x.price - t0.price), targets = [T(e.price + d * width, 'Triangle thrust = widest width', 'tri:thrust', 3)]
  for (const [m, p] of WAVE5_OF_W1) targets.push(T(e.price + d * m * tl, `Post-triangle leg = ${m} x prior leg`, `w5w1:${m}`, p * 0.5))
  return { setup: 'triangle_end', dir: d, pattern, points: q, labels: ['', '', 'A', 'B', 'C', 'D', 'E'], inval, targets,
    f: { fib, structure: structure(k, [[x.idx, a.idx, 3], [a.idx, b.idx, 3], [b.idx, c.idx, 3], [c.idx, dd.idx, 3], [dd.idx, e.idx, 3]]), volume: volLighter(x.idx, e.idx, t0.idx, x.idx),
      higher_degree: hdScore(k, e.idx, d), proportion: proportion([a.idx - x.idx, e.idx - dd.idx]), alternation: 0.5, divergence: 0.5, channel: 0.5, rsi_extreme: 0.5 }, ratios: {} } }

function wave5End(pts, k, tol) { if (pts.length < 6) return null; const q = pts.slice(-6), [s, e1, e2, e3, e4, e5] = q, d = sgn(e1.price - s.price)
  if (!d || !kindsOk(q, -d)) return null; const w1 = Math.abs(e1.price - s.price), w3 = Math.abs(e3.price - e2.price), w5 = Math.abs(e5.price - e4.price)
  if (d * (e2.price - s.price) <= 0 || d * (e3.price - e1.price) <= 0 || d * (e4.price - e1.price) <= 0) return null
  if (w3 < w1 && w3 < w5) return null; if (d * (e5.price - e3.price) <= 0) return null
  const w13 = Math.abs(e3.price - s.price), r13 = w5 / w13, r1 = w5 / w1, inZ = 0.618 * (1 - tol) <= r13 && r13 <= 1.0 * (1 + tol), [feq] = levelFit(r1, WAVE5_OF_W1, tol)
  if (!(inZ || feq > 0.6) || !aoZeroReset(e3.idx, e4.idx, d)) return null
  const div = regularDiv([e2.idx, e3.idx], [e4.idx, e5.idx], d); if (div <= 0.55) return null
  if (!(trendBreak(e2, e4, d) || rejection(e5.idx, -d) || choch(e5.idx, -d))) return null
  const nd = -d, whole = Math.abs(e5.price - s.price), targets = [T(e4.price, 'Wave 4 area', 'w5rev:w4', 2)]
  for (const [l, p] of [[0.382, 2], [0.5, 1.5], [0.618, 1]]) targets.push(T(e5.price + nd * l * whole, `${(l * 100).toFixed(1)}% retrace of the impulse`, `w5rev:${l}`, p))
  return { setup: 'wave5_end', dir: nd, pattern: 'impulse', points: q, labels: ['0', '1', '2', '3', '4', '5'], inval: e5.price, stopLevel: e5.price, targets,
    f: { fib: Math.max(feq, inZ ? 1 : 0), structure: structure(k, [[s.idx, e1.idx, 5], [e4.idx, e5.idx, 5]]), volume: volLighter(e4.idx, e5.idx, e2.idx, e3.idx), higher_degree: hdScore(k, e5.idx, nd),
      proportion: proportion([e1.idx - s.idx, e5.idx - e4.idx]), alternation: 0.5, channel: 0.5, divergence: div, rsi_extreme: rsiExtreme(e4.idx, e5.idx, d) }, ratios: {} } }

function fifthWatch(pts, k, tol) { if (pts.length < 6) return null; const q = pts.slice(-6), [s, e1, e2, e3, e4, e5] = q, d = sgn(e1.price - s.price)
  if (!d || !kindsOk(q, -d)) return null; const w1 = Math.abs(e1.price - s.price), w3 = Math.abs(e3.price - e2.price), w5 = Math.abs(e5.price - e4.price)
  if (d * (e2.price - s.price) <= 0 || d * (e3.price - e1.price) <= 0 || d * (e4.price - e1.price) <= 0 || (w3 < w1 && w3 < w5)) return null
  const f = {}; for (const x of FEATURES) f[x] = 0.5; f.divergence = regularDiv([e2.idx, e3.idx], [e4.idx, e5.idx], d); f.volume = volLighter(e4.idx, e5.idx, e2.idx, e3.idx)
  return { setup: 'fifth_wave_watch', dir: -d, pattern: 'impulse', points: q, labels: ['0', '1', '2', '3', '4', '5'], inval: e5.price, targets: [], f, ratios: {} } }
const SETUPS = [wave2End, wave4End, correctionEnd, triangleEnd, wave5End]

// ===================== engine (engine.py) =====================
function htfConfluence(k, turn) { const atr = atrNow[NOW] || 0; let ok = false
  if (k > 0) { const pv = zz[k - 1].piv, m = countBefore(pv, turn.idx)
    if (m >= 2 && pv[m - 1].kind === -turn.kind) { const leg = Math.abs(pv[m - 1].price - pv[m - 2].price)
      if (leg > 0) { const r = Math.abs(pv[m - 1].price - turn.price) / leg, t = tolerance(); if (HTF_FIB[0] * (1 - t) <= r && r <= HTF_FIB[1] * (1 + t)) ok = true } } }
  for (let kk = 0; kk < k && !ok; kk++) { const pv = zz[kk].piv, m = countBefore(pv, turn.idx); for (let j = 0; j < m; j++) { const p = pv[j]; if (p.kind === turn.kind && Math.abs(p.price - turn.price) <= HTF_LEVEL_ATR * atr) { ok = true; break } } }
  return ok }
function bounceOk(k, c) { const turn = c.points[c.points.length - 1], nd = c.dir; if (!choch(turn.idx, nd)) return false; const pts = c.points
  if (higherTrend(k, turn.idx) === nd && pts.length >= 3) { const p3 = pts[pts.length - 3], p2 = pts[pts.length - 2]
    const sh = aoShallow(p2.idx, turn.idx, p3.idx, p2.idx, nd), hid = hiddenDiv(p3.idx, turn.idx, nd), reg = c.setup === 'correction_end' ? (c.f.divergence ?? 0.5) : 0.5
    if (sh && (hid > 0.55 || reg > 0.55)) return true }
  if (htfConfluence(k, turn)) { const pv = zz[k].piv, m = countBefore(pv, turn.idx); let j = m - 1; while (j >= 0 && pv[j].kind !== turn.kind) j--
    if (j >= 0) { const a0 = j > 0 ? pv[j - 1].idx : Math.max(0, pv[j].idx - 5); if (regularDiv([a0, pv[j].idx], [pv[j].idx + 1, turn.idx], -nd) > 0.55) return true } }
  return false }
function broken(c) { const t = c.points[c.points.length - 1], a = t.idx + 1; if (a > NOW) return false
  if (c.dir > 0) { for (let j = a; j <= NOW; j++) if (L[j] <= c.inval) return true } else { for (let j = a; j <= NOW; j++) if (H[j] >= c.inval) return true } return false }
function candidates(k) { const z = zz[k], conf = z.piv.slice(-8), tent = z.tent(), seqs = [], tol = tolerance()
  if (tent && conf.length && tent.idx > conf[conf.length - 1].idx) { const mv = tent.kind === 1 ? tent.price - Cl[NOW] : Cl[NOW] - tent.price; if (mv >= DEG[k].trig * atrNow[NOW]) seqs.push(conf.slice(-7).concat([tent])) }
  if (conf.length) seqs.push(conf.slice(-8))
  const out = []; for (const sq of seqs) { for (const fn of SETUPS) { const c = fn(sq, k, tol); if (c) out.push(c) } const w = fifthWatch(sq, k, tol); if (w) out.push(w) }
  return out }

const fired = new Set(), openT = [], closedT = [], sigAt = DEG.map(() => new Map()), watchAt = new Array(n).fill(false)
function manageOpen(i) { const keep = []; for (const tr of openT) { const d = tr.dir, stopped = d > 0 ? L[i] <= tr.stop : H[i] >= tr.stop, fav = d > 0 ? H[i] : L[i]
    if (!stopped) for (const t of tr.targets) if (d * (fav - t.price) >= 0) t.hit = true
    const prim = tr.targets.some(t => t.price === tr.primary && t.hit), timeout = i - tr.opened >= DEG[tr.k].hold
    if (prim || stopped || timeout) { const r = prim ? tr.rr : stopped ? -1 : d * (Cl[i] - tr.entry) / tr.risk
      closedT.push({ k: tr.k, setup: tr.setup, i0: tr.opened, i1: i, r, exit: prim ? 'target' : stopped ? 'invalidated' : 'timeout', entry: tr.entry, stop: tr.stop })
      const dn = DEG[tr.k].name; learn(tr.setup, dn, tr.f, prim); for (const t of tr.targets) learnTarget(t.key, dn, t.hit)
      if (prim) for (const [nm, lv] of [['w2_retrace', WAVE2_RETRACE], ['w4_retrace', WAVE4_RETRACE]]) { const v = tr.ratios[nm]; if (v != null) { const [, l] = levelFit(v, lv, 1); LR.tolErr.push(Math.abs((v - l) / l)); if (LR.tolErr.length > 500) LR.tolErr.shift() } }
      } else keep.push(tr) } openT.length = 0; openT.push(...keep) }
function scan(k) { const dn = DEG[k].name, atr = atrNow[NOW]
  let cs = candidates(k).filter(c => c.setup === 'fifth_wave_watch' || !broken(c)); if (!P.w5) cs = cs.filter(c => c.setup !== 'wave5_end'); if (!cs.length) return
  const sc = cs.map(c => [confidence(c.setup, dn, c.f), c]).sort((a, b) => b[0] - a[0])
  for (const [conf, c] of sc) { const t = c.points[c.points.length - 1], key = `${k}|${c.setup}|${c.pattern}|${t.idx}|${t.price}`; if (fired.has(key)) continue
    if (c.setup === 'fifth_wave_watch') { if (fired.has(`${k}|wave5_end|impulse|${t.idx}|${t.price}`)) continue; if (conf >= P.minConf * 0.9) { fired.add(key); if (k === SHOWK) watchAt[NOW] = true } continue }
    const warm = nOf(c.setup, dn) < P.warm; if (warm && conf < P.minConf) continue
    if (dn === 'bounce' && !bounceOk(k, c)) continue
    const d = c.dir, entry = Cl[NOW], stop = (c.stopLevel ?? c.inval) - d * 0.1 * atr, risk = d * (entry - stop); if (risk <= 0) continue
    const tg = c.targets.filter(x => d * (x.price - entry) > 0).map(x => ({ price: x.price, label: x.label, key: x.key, rr: d * (x.price - entry) / risk, prob: Math.round(targetProb(x.key, dn, x.prior) * 1000) / 1000, hit: false }))
    if (!tg.length) continue; tg.sort((a, b) => d * (a.price - entry) - d * (b.price - entry))
    const ok = tg.filter(x => Math.round(x.rr * 100) / 100 >= P.minRR), prim = ok.length ? ok.reduce((m, x) => x.prob * Math.min(Math.round(x.rr * 100) / 100, 4) > m.prob * Math.min(Math.round(m.rr * 100) / 100, 4) ? x : m) : tg[tg.length - 1]
    const rr = Math.round(prim.rr * 100) / 100; if (rr < P.minRR) continue
    if (!warm) { const p = modelScore(c.setup, dn, c.f); if (p * rr - (1 - p) < P.minEV) continue }
    fired.add(key)
    openT.push({ k, setup: c.setup, dir: d, entry, stop, risk, targets: tg, primary: prim.price, rr, f: c.f, ratios: c.ratios, opened: NOW })
    if (!sigAt[k].has(NOW)) sigAt[k].set(NOW, { dir: d, stop, target: prim.price, setup: c.setup, pattern: c.pattern, conf }) } }

const SHOWK = { 'Long-term': 0, 'Short-term': 1, 'Bounce': 2 }[P.show] ?? 1
for (let i = 0; i < n; i++) { NOW = i; const a = atrNow[i]
  for (const z of zz) z.update(i, a); micro.update(i, a)
  manageOpen(i)
  if (!atrReady[i]) continue
  for (let k = 0; k < DEG.length; k++) scan(k) }

// ===================== orders: one part per horizon, one shared Bitunix balance =====================
const cost = (P.feePct + P.slipPct) / 100, NAMES = ['Long-term', 'Short-term', 'Bounce'], SH = ['LT', 'ST', 'B']
const SETUP_NAME = { wave2_end: 'end of wave 2', wave4_end: 'end of wave 4', correction_end: 'end of A-B-C', triangle_end: 'triangle end', wave5_end: 'wave-5 reversal' }
const mkPart = k => ({ name: 'HyperWave ' + NAMES[k], short: SH[k], fn: (i, s) => {
  if (s.pos && s.barsIn >= DEG[k].hold) s.exit(close[i], 'Time')
  if (s.pos) return; const g = sigAt[k].get(i); if (!g) return
  const o = { riskPct: P.risk, maxLev: P.maxLev, stop: g.stop, targets: [{ price: g.target, why: 'Fib target' }], tag: SH[k] + ' ' + SETUP_NAME[g.setup] }
  if (g.dir > 0) s.buy(o); else s.sell(o) } })
const parts = []; if (P.useL) parts.push(mkPart(0)); if (P.useS) parts.push(mkPart(1)); if (P.useB) parts.push(mkPart(2))
if (!parts.length) throw new Error('Switch on at least one of long-term, short-term or bounce trades in Settings.')
const bt = strategy.runMulti(parts, { cost, funding8h: P.funding / 100, fundingShortMult: 0.5, from: P.from, to: P.to, capital: 10000, costLabel: cost * 100, fundingLabel: P.funding,
  alertInfo: { balance: P.balance, lev: P.exLev, qtyDec: P.qtyDec, maxLev: P.maxLev, exchange: 'Bitunix' } })

// ===================== projected path (where the count says price may go next) =====================
// Prices: the site's ratios (most likely learned target for the next trend wave, 38.2% for wave 4, wave 5 = wave 1,
// zigzag C = A ending in the wave-4 area). Timing: proportional to the count's own earlier legs ("the right look").
// A projection is a scenario, not a forecast: it is only valid while price stays on the right side of the invalidation level.
const ms = (() => { const d = []; for (let j = Math.max(1, n - 60); j < n; j++) d.push(time[j] - time[j - 1]); d.sort((a, b) => a - b); return d.length ? d[d.length >> 1] : 36e5 })()   // typical bar spacing
const reachedSince = (i, dir) => { let m = dir > 0 ? -Infinity : Infinity; for (let j = i + 1; j < n; j++) m = dir > 0 ? Math.max(m, H[j]) : Math.min(m, L[j]); return m }
// only targets price has NOT reached yet since the turn (the wave in progress has already passed the others)
const bestTarget = (c, dn, from, dir, turnIdx, pos) => { const ex = reachedSince(turnIdx, dir), lim = isFinite(ex) && dir * (ex - from) > 0 ? ex : from
  const t = c.targets.filter(x => dir * (x.price - lim) > 0 && (!pos || x.price > 0)); if (!t.length) return null
  return t.reduce((m, x) => targetProb(x.key, dn, x.prior) > targetProb(m.key, dn, m.prior) ? x : m) }
const clampT = (t, lo, hi) => Math.max(1, Math.round(Math.min(hi, Math.max(lo, t))))
function impulseFrom(s, e1, e2, d, c, dn) {   // from the end of wave 2: waves 3, 4, 5
  const w1 = Math.abs(e1.price - s.price), t1 = Math.max(1, e1.idx - s.idx), t2 = Math.max(1, e2.idx - e1.idx), r2 = Math.abs(e1.price - e2.price) / w1
  const tg = bestTarget(c, dn, e2.price, d, e2.idx); if (!tg) return null; let p3 = tg.price, l3 = Math.abs(p3 - e2.price)
  const i3 = e2.idx + clampT(t1 * l3 / w1, 0.5 * t1, 2.5 * t1)
  let p4 = p3 - d * 0.382 * l3, p5 = p4 + d * w1
  const i4 = i3 + clampT(r2 >= 0.5 ? t2 * 1.5 : t2 / 0.67, 1, 3 * t1), i5 = i4 + t1   // alternation: a sharp 2 -> sideways 4
  if (p3 <= 0 || p4 <= 0 || p5 <= 0) {   // multi-year moves: do the same Fibonacci maths in percentage (log) terms
    const lg = Math.log, m3 = tg ? +tg.key.split(':')[1] || 1.618 : 1.618, W1 = Math.abs(lg(e1.price) - lg(s.price)), L3 = m3 * W1
    p3 = Math.exp(lg(e2.price) + d * L3); p4 = Math.exp(lg(p3) - d * 0.382 * L3); p5 = Math.exp(lg(p4) + d * W1) }
  return [{ i: e2.idx, p: e2.price, lb: '' }, { i: i3, p: p3, lb: '3', why: tg ? tg.label : 'W3 = 1.618 x W1' }, { i: i4, p: p4, lb: '4', why: '38.2% of W3' }, { i: i5, p: p5, lb: '5', why: 'W5 = W1' }] }
function abcTo(from, end, tA) {                // zigzag: C = A, B retraces half of A, ends at `end`
  const d = sgn(end - from.price), tot = Math.abs(end - from.price), A = tot / 1.5
  const pa = from.price + d * A, pb = pa - d * 0.5 * A, ia = from.idx + tA, ib = ia + clampT(tA * 0.6, 1, 1e9), ic = ib + tA
  return [{ i: from.idx, p: from.price, lb: '' }, { i: ia, p: pa, lb: 'A' }, { i: ib, p: pb, lb: 'B' }, { i: ic, p: end, lb: 'C', why: 'C = A, ending in the wave-4 area' }] }
function project0(c, dn) { const q = c.points, d = c.dir
  if (c.setup === 'wave2_end') return impulseFrom(q[0], q[1], q[2], d, c, dn)
  if (c.setup === 'correction_end') { const path = impulseFrom(q[0], q[1], q[4], d, c, dn); path.forEach(x => { if (x.lb) x.lb = '(' + x.lb + ')' }); return path }
  if (c.setup === 'wave4_end') { const [s, e1, , e3, e4] = q, w1 = Math.abs(e1.price - s.price), t1 = Math.max(1, e1.idx - s.idx)
    const tg = bestTarget(c, dn, e4.price, d, e4.idx, true); if (!tg) return null; const i5 = e4.idx + clampT(t1 * Math.abs(tg.price - e4.price) / w1, 0.5 * t1, 2.5 * t1)
    const abc = abcTo({ idx: i5, price: tg.price }, e4.price, Math.max(1, e4.idx - e3.idx)).slice(1)
    return [{ i: e4.idx, p: e4.price, lb: '' }, { i: i5, p: tg.price, lb: '5', why: tg.label }, ...abc] }
  if (c.setup === 'wave5_end') { const [, , , e3, e4, e5] = q; if (d * (reachedSince(e5.idx, d) - e4.price) >= 0) return null; return abcTo(e5, e4.price, Math.max(1, e4.idx - e3.idx)) }
  if (c.setup === 'triangle_end') { const [, x, a, , , , e] = q, tg = c.targets[0]; if (d * (reachedSince(e.idx, d) - tg.price) >= 0) return null
    return [{ i: e.idx, p: e.price, lb: '' }, { i: e.idx + Math.max(1, a.idx - x.idx), p: tg.price, lb: 'thrust', why: tg.label }] }
  return null }
function project(c, dn) { const path = project0(c, dn); if (!path) return null
  // the first leg isn't finished (its target is still ahead), so it can't end in the past: push the rest of the path forward
  if (path[1].i < n) { const dl = n - path[1].i; for (let j = 1; j < path.length; j++) path[j].i += dl }
  return path }
const fmtT = i => { const t = i < n ? time[i] : time[n - 1] + (i - n + 1) * ms; return new Date(t).toISOString().slice(0, 10) }
function drawPath(path, title, color, width) {
  const end = path[path.length - 1].i, F = Math.max(0, end - (n - 1)), arr = new Array(n).fill(null)
  for (let j = 1; j < path.length; j++) { const a = path[j - 1], b = path[j]
    for (let x = a.i; x <= b.i; x++) { const k = x - F; if (k >= 0 && k < n) arr[k] = a.p + (b.p - a.p) * (x - a.i) / Math.max(1, b.i - a.i) } }
  plot(arr, title, color, { width, offset: F })
  log(`${title}: ` + path.slice(1).map(x => `${x.lb} → ${x.p.toFixed(2)} (~${fmtT(x.i)}${x.why ? ', ' + x.why : ''})`).join(' · ')) }

// ===================== on the chart =====================
// zigzag of the chosen wave size, current count labels, its Fibonacci targets and invalidation
{ NOW = n - 1
  // use the wave size picked in Settings; if it has no count with a path still ahead, fall back to the next size
  const order = [SHOWK, ...[1, 0, 2].filter(k => k !== SHOWK)]; let K = SHOWK, cs = [], prim = null
  for (const k of order) { const dn = DEG[k].name, c2 = candidates(k).filter(c => c.setup !== 'fifth_wave_watch' && !broken(c)).map(c => [confidence(c.setup, dn, c.f), c]).sort((a, b) => b[0] - a[0])
    const pp = c2.length ? project(c2[0][1], dn) : null; if (pp) { K = k; cs = c2; prim = pp; break } if (k === SHOWK) { cs = c2 } }
  if (K !== SHOWK) log(`${NAMES[SHOWK]} waves: ${cs.length ? 'price is already past this count’s targets' : 'no clear count right now'}, so the projection uses the ${NAMES[K].toLowerCase()} waves.`)
  const dnS = DEG[K].name, z = zz[K], pv = z.piv.concat(z.tent() ? [z.tent()] : []), line = new Array(n).fill(null)
  for (let j = 1; j < pv.length; j++) { const a = pv[j - 1], b = pv[j]; for (let x = a.idx; x <= b.idx; x++) line[x] = a.price + (b.price - a.price) * (x - a.idx) / Math.max(1, b.idx - a.idx) }
  plot(line, NAMES[K] + ' waves', '#ff9800', { width: 2 })
  if (cs.length) { const [cf, c] = cs[0], marks = {}
    c.points.forEach((p, j) => { const lb = c.labels[j]; if (!lb) return; const id = lb + (p.kind > 0 ? 'h' : 'l'); (marks[id] = marks[id] || { lb, hi: p.kind > 0, d: new Array(n).fill(false) }).d[p.idx] = true })
    for (const m of Object.values(marks)) plotshape(m.d, 'Wave ' + m.lb, { location: m.hi ? 'abovebar' : 'belowbar', shape: 'circle', color: '#ff9800', text: m.lb })
    hline(c.inval, `Count invalid (${SETUP_NAME[c.setup] || c.setup}, ${(cf * 100).toFixed(0)}% conf)`, '#f23645')
    for (const t of c.targets) if (t.price > 0) hline(t.price, `${t.label} (${(targetProb(t.key, dnS, t.prior) * 100).toFixed(0)}% learned)`, '#089981')
    log(`${NAMES[K]} count: ${c.dir > 0 ? 'LONG' : 'SHORT'} setup, ${SETUP_NAME[c.setup] || c.setup} (${c.pattern}), confidence ${(cf * 100).toFixed(0)}%, invalid at ${c.inval}`)
    if (prim) drawPath(prim, 'Projected path (primary count)', '#e040fb', 2.5); else log('Price is already past every target of the current counts, so there is no path to project. A new count forms after the next swing.')
    const alt = cs.slice(1).find(([, c2]) => c2.dir !== c.dir || c2.setup !== c.setup)
    if (P.showAlt && alt) { const ap = project(alt[1], dnS); if (ap) drawPath(ap, `Projected path (alternate: ${SETUP_NAME[alt[1].setup]}, ${(alt[0] * 100).toFixed(0)}%)`, '#9e9e9e', 1.5) } }
  else log(`No clear count at any wave size right now. The site: don't force a count; wait.`) }
plotshape(watchAt, 'Five waves may be complete', { location: 'abovebar', shape: 'triangledown', color: '#9c27b0', text: '5?' })
for (const sl of bt.sleeves) plot(sl.stopLine, sl.name + ' stop', '#f23645', { style: 'circles' })
if (P.debug) { const net = r => r.r - cost * 2 * r.entry / Math.abs(r.entry - r.stop), grp = {}
  for (const t of closedT) { const g = grp[DEG[t.k].name + '/' + t.setup] = grp[DEG[t.k].name + '/' + t.setup] || [0, 0]; g[0]++; g[1] += net(t) }
  log(`paper calls tracked: ${closedT.length}, avg net R ${(closedT.reduce((a, t) => a + net(t), 0) / Math.max(1, closedT.length)).toFixed(3)}, fib tolerance ${tolerance().toFixed(3)}`)
  for (const [k2, g] of Object.entries(grp)) log(`  ${k2}: ${g[0]} calls, avg net R ${(g[1] / g[0]).toFixed(2)}`) }
