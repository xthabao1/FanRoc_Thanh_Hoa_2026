/* ========================================================
   MINI FANROC – app.js
   Scoring logic, timer, flood meter, log
   ======================================================== */

// ---- State ----
const state = {
  blue: { plastic: 0, foam: 0, ball: 0, sand: 0, penalty: 0 },
  red:  { plastic: 0, foam: 0, ball: 0, sand: 0, penalty: 0 },
  floodLevel: 0,      // 0-3
  barrierActive: false,
  timerSeconds: 180,
  timerRunning: false,
  timerInterval: null,
  matchStarted: false,
};

// ---- Point values ----
const POINTS = {
  plastic: 5,
  foam: 8,
  ball: 20,
  sand: 15,
  sandStack: 10,   // bonus per sandbag from 2nd onward
};

const LIMITS = {
  plastic: 20,
  foam: 20,
  ball: 99,
  sand: 4,
};

const RP_VALUES = { win: 3, tie: 1, sandbag: 1, flood: 1 };

// ---- DOM Helpers ----
const el = id => document.getElementById(id);

// ---- Adjust counters ----
function adjust(alliance, item, delta) {
  const cur = state[alliance][item];
  const max = LIMITS[item] ?? 99;
  const next = Math.max(0, Math.min(max, cur + delta));
  if (next === cur) return;
  state[alliance][item] = next;

  // Banh phản ứng: auto lower flood by 1
  if (item === 'ball' && delta > 0) {
    adjustFlood(-1);
    addLog(`⚡ Liên minh ${alliance === 'blue' ? 'Xanh' : 'Đỏ'} thu Banh phản ứng → lũ hạ 1 nấc`, alliance);
  }

  recalc();
  popAnim(`${alliance}-${item}`);
  addLog(`${allianceLabel(alliance)} +${delta > 0 ? '+' : ''}${delta} ${itemLabel(item)}`, alliance);
}

// ---- Penalty ----
function addPenalty(alliance, amount) {
  state[alliance].penalty += amount;
  recalc();
  addLog(`${allianceLabel(alliance)} Phạt điểm ${amount}`, alliance);
}

// ---- Flood ----
function adjustFlood(delta) {
  state.floodLevel = Math.max(0, Math.min(3, state.floodLevel + delta));
  renderFlood();
  if (delta > 0) addLog(`💧 Mực nước dâng → Mức ${state.floodLevel}`, 'sys');
  else if (delta < 0) addLog(`✅ Mực nước hạ → Mức ${state.floodLevel}`, 'sys');
}

function renderFlood() {
  const fill = el('floodFill');
  const statusEl = el('floodStatus');
  const pct = [0, 33, 66, 100][state.floodLevel];
  fill.style.width = pct + '%';
  fill.className = `flood-fill level-${state.floodLevel}`;

  const labels = [
    ['Bình thường (Mức 0)', 'status-ok'],
    ['Cảnh báo ⚠ (Mức 1)', 'status-warn'],
    ['Nguy hiểm 🔶 (Mức 2)', 'status-orange'],
    ['BÁO ĐỘNG 🔴 (Vỡ đê!)', 'status-danger'],
  ];
  statusEl.textContent = labels[state.floodLevel][0];
  statusEl.className = 'flood-status-text ' + labels[state.floodLevel][1];
}

function toggleBarrier() {
  state.barrierActive = !state.barrierActive;
  el('barrierBtn').classList.toggle('active', state.barrierActive);
  addLog(state.barrierActive ? '🚧 Tấm chắn phụ đã được đặt!' : '✅ Tấm chắn đã gỡ bỏ', 'sys');
}

// ---- Score Calculation ----
function calcScore(alliance) {
  const s = state[alliance];
  const coop = el(`${alliance}-coop`)?.checked;
  const emerg = el(`${alliance}-emergency`)?.checked;

  // Base items
  const plasticPts = s.plastic * POINTS.plastic;
  const foamPts    = s.foam * POINTS.foam;
  const ballPts    = s.ball * POINTS.ball;

  // End-game sandbags: 1st bag = 15pts, bags 2-4 = 15+10=25pts each
  let sandPts = 0;
  for (let i = 0; i < s.sand; i++) {
    sandPts += i === 0 ? POINTS.sand : POINTS.sand + POINTS.sandStack;
  }

  let vth = plasticPts + foamPts + ballPts;
  let multiplier = 1.0;
  if (coop)  multiplier *= 1.5;
  if (emerg) multiplier *= 2.0;

  const total = Math.max(0, Math.round(vth * multiplier) + sandPts + s.penalty);

  // Update breakdown labels
  el(`${alliance}-plastic-pts`).textContent = plasticPts + ' điểm';
  el(`${alliance}-foam-pts`).textContent    = foamPts    + ' điểm';
  el(`${alliance}-ball-pts`).textContent    = ballPts    + ' điểm';
  el(`${alliance}-sand-pts`).textContent    = sandPts    + ' điểm';
  el(`${alliance}-penalty`).textContent     = s.penalty  + ' điểm';

  return total;
}

function calcRP(alliance) {
  let rp = 0;
  if (el(`${alliance}-rp-win`)?.checked)     rp += RP_VALUES.win;
  if (el(`${alliance}-rp-tie`)?.checked)     rp += RP_VALUES.tie;
  if (el(`${alliance}-rp-sandbag`)?.checked) rp += RP_VALUES.sandbag;
  if (el(`${alliance}-rp-flood`)?.checked)   rp += RP_VALUES.flood;
  return rp;
}

function recalc() {
  const blueScore = calcScore('blue');
  const redScore  = calcScore('red');
  const blueRP    = calcRP('blue');
  const redRP     = calcRP('red');

  el('blueTotal').textContent = blueScore;
  el('redTotal').textContent  = redScore;
  el('blue-rp').textContent   = blueRP + ' RP';
  el('red-rp').textContent    = redRP  + ' RP';

  el('resBlueFinal').textContent = blueScore;
  el('resRedFinal').textContent  = redScore;

  // Result label
  let label = '—';
  if (blueScore > redScore) label = '🏆 LIÊN MINH XANH THẮNG!';
  else if (redScore > blueScore) label = '🏆 LIÊN MINH ĐỎ THẮNG!';
  else if (blueScore === redScore && blueScore > 0) label = '🤝 HÒA TRẬN';
  el('resultLabel').textContent = label;

  updateCounterDisplays();
}

function updateCounterDisplays() {
  ['blue', 'red'].forEach(a => {
    ['plastic', 'foam', 'ball', 'sand'].forEach(item => {
      el(`${a}-${item}`).textContent = state[a][item];
    });
  });
}

// ---- Timer ----
function startTimer() {
  if (state.timerRunning) return;
  state.timerRunning = true;
  state.matchStarted = true;
  el('btnStart').disabled = true;
  el('btnPause').disabled = false;

  state.timerInterval = setInterval(() => {
    state.timerSeconds--;
    renderTimer();

    // Phase logic
    if (state.timerSeconds === 120) addLog('⚡ GIAI ĐOẠN 2 BẮT ĐẦU – Tăng tốc dọn rác!', 'sys');
    if (state.timerSeconds === 30)  addLog('🏖️ GIAI ĐOẠN 3 – END-GAME! Gia cố đê bao!', 'sys');
    if (state.timerSeconds <= 0) {
      clearInterval(state.timerInterval);
      state.timerRunning = false;
      state.timerSeconds = 0;
      renderTimer();
      addLog('🔔 KẾT THÚC TRẬN ĐẤU!', 'sys');
      el('btnPause').disabled = true;
    }
  }, 1000);
}

function pauseTimer() {
  if (!state.timerRunning) return;
  clearInterval(state.timerInterval);
  state.timerRunning = false;
  el('btnStart').disabled = false;
  el('btnPause').disabled = true;
  addLog('⏸ Trận đấu tạm dừng', 'sys');
}

function renderTimer() {
  const m = Math.floor(state.timerSeconds / 60);
  const s = state.timerSeconds % 60;
  el('timerDisplay').textContent = `${m}:${s.toString().padStart(2,'0')}`;

  const disp = el('timerDisplay');
  const phaseEl = el('phaseLabel');
  disp.className = 'timer-display';

  if (state.timerSeconds > 120) {
    disp.classList.add('phase-1');
    phaseEl.textContent = '⚡ GIAI ĐOẠN 1 – Ứng phó';
  } else if (state.timerSeconds > 30) {
    disp.classList.add('phase-2');
    phaseEl.textContent = '💧 GIAI ĐOẠN 2 – Gia tăng';
  } else if (state.timerSeconds > 0) {
    disp.classList.add('phase-3');
    phaseEl.textContent = '🏖️ END-GAME – Gia cố đê!';
  } else {
    phaseEl.textContent = '🔔 KẾT THÚC TRẬN ĐẤU';
  }
}

// ---- Reset ----
function resetAll() {
  if (!confirm('Xác nhận reset toàn bộ trận đấu?')) return;
  clearInterval(state.timerInterval);

  state.blue = { plastic: 0, foam: 0, ball: 0, sand: 0, penalty: 0 };
  state.red  = { plastic: 0, foam: 0, ball: 0, sand: 0, penalty: 0 };
  state.floodLevel = 0;
  state.barrierActive = false;
  state.timerSeconds = 180;
  state.timerRunning = false;
  state.matchStarted = false;

  // Reset checkboxes
  ['blue','red'].forEach(a => {
    ['coop','emergency','rp-win','rp-tie','rp-sandbag','rp-flood'].forEach(id => {
      const cb = el(`${a}-${id}`);
      if (cb) cb.checked = false;
    });
  });

  el('btnStart').disabled = false;
  el('btnPause').disabled = true;
  el('barrierBtn').classList.remove('active');
  el('phaseLabel').textContent = 'Chưa bắt đầu';

  renderTimer();
  renderFlood();
  recalc();
  el('logList').innerHTML = '';
  addLog('🔄 Sân đấu đã được reset về trạng thái ban đầu.', 'sys');
}

// ---- Log ----
function addLog(msg, type = 'sys') {
  const logList = el('logList');
  const elapsed = 180 - state.timerSeconds;
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  const timeStr = `${m}:${s.toString().padStart(2,'0')}`;

  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;
  entry.innerHTML = `<span class="log-time">${timeStr}</span><span>${msg}</span>`;
  logList.prepend(entry);

  // Keep max 50 entries
  while (logList.children.length > 50) logList.lastChild.remove();
}

// ---- Pop animation ----
function popAnim(prefix) {
  const el2 = el(prefix);
  if (!el2) return;
  el2.classList.remove('score-pop');
  void el2.offsetWidth;
  el2.classList.add('score-pop');
}

// ---- Export ----
function exportResult() {
  const blueScore = calcScore('blue');
  const redScore  = calcScore('red');

  const winner = blueScore > redScore ? 'LIÊN MINH XANH'
               : redScore > blueScore ? 'LIÊN MINH ĐỎ'
               : 'HÒA TRẬN';

  const lines = [
    '══════════════════════════════════════',
    '      MINI FANROC – KẾT QUẢ TRẬN ĐẤU',
    '══════════════════════════════════════',
    `Ngày: ${new Date().toLocaleDateString('vi-VN')}  Giờ: ${new Date().toLocaleTimeString('vi-VN')}`,
    '',
    '─── LIÊN MINH XANH ─────────────────',
    `  Chai nhựa  : ${state.blue.plastic} × 5đ = ${state.blue.plastic * 5}đ`,
    `  Khối xốp   : ${state.blue.foam} × 8đ = ${state.blue.foam * 8}đ`,
    `  Banh PH    : ${state.blue.ball} × 20đ = ${state.blue.ball * 20}đ`,
    `  Bao cát    : ${state.blue.sand} bao`,
    `  Phạt điểm  : ${state.blue.penalty}đ`,
    `  HỆ SỐ HỢP TÁC : ${el('blue-coop').checked ? '×1.5' : 'Không'}`,
    `  HỆ SỐ KHẨN CẤP: ${el('blue-emergency').checked ? '×2.0' : 'Không'}`,
    `  ► TỔNG: ${blueScore} điểm  |  RP: ${calcRP('blue')}`,
    '',
    '─── LIÊN MINH ĐỎ ───────────────────',
    `  Chai nhựa  : ${state.red.plastic} × 5đ = ${state.red.plastic * 5}đ`,
    `  Khối xốp   : ${state.red.foam} × 8đ = ${state.red.foam * 8}đ`,
    `  Banh PH    : ${state.red.ball} × 20đ = ${state.red.ball * 20}đ`,
    `  Bao cát    : ${state.red.sand} bao`,
    `  Phạt điểm  : ${state.red.penalty}đ`,
    `  HỆ SỐ HỢP TÁC : ${el('red-coop').checked ? '×1.5' : 'Không'}`,
    `  HỆ SỐ KHẨN CẤP: ${el('red-emergency').checked ? '×2.0' : 'Không'}`,
    `  ► TỔNG: ${redScore} điểm  |  RP: ${calcRP('red')}`,
    '',
    '══════════════════════════════════════',
    `  KẾT QUẢ: ${winner}`,
    `  ${blueScore} – ${redScore}`,
    '══════════════════════════════════════',
  ];

  el('exportText').textContent = lines.join('\n');
  el('exportModal').classList.add('open');
}

function copyResult() {
  navigator.clipboard.writeText(el('exportText').textContent)
    .then(() => alert('Đã sao chép kết quả!'))
    .catch(() => alert('Không thể sao chép, vui lòng chọn thủ công.'));
}

function closeModal() {
  el('exportModal').classList.remove('open');
}

// ---- Helpers ----
function allianceLabel(a) { return a === 'blue' ? '🔵 Xanh' : '🔴 Đỏ'; }
function itemLabel(item) {
  return { plastic: 'Chai nhựa', foam: 'Khối xốp', ball: 'Banh PH', sand: 'Bao cát' }[item] ?? item;
}

// ---- Init ----
renderTimer();
renderFlood();
recalc();
addLog('📋 Hệ thống tính điểm MINI FANROC đã sẵn sàng!', 'sys');