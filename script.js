// =========================================
// Application State & Offline Storage
// =========================================
const STORAGE_KEY = 'cricscore_offline_state_v1';

let activeSquadTab = 'A';
let pendingExtraType = 'wide';
let historyStack = [];

let state = {
  matchName: '',
  totalOvers: 5,
  teamA: { name: 'Team 1', players: [] },
  teamB: { name: 'Team 2', players: [] },
  currentInnings: 0, // 0 = 1st innings, 1 = 2nd innings
  matchOver: false,
  innings: []
};

function createEmptyInnings(batTeamKey, bowlTeamKey) {
  const batTeam = batTeamKey === 'A' ? state.teamA : state.teamB;
  const bowlTeam = bowlTeamKey === 'A' ? state.teamA : state.teamB;

  const batsmen = batTeam.players.map((p, idx) => ({
    id: idx,
    name: p.name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false,
    dismissal: 'not out'
  }));

  const bowlers = bowlTeam.players.map((p, idx) => ({
    id: idx,
    name: p.name,
    bowlStyle: p.bowlStyle,
    legalBalls: 0,
    maidens: 0,
    runsConceded: 0,
    wickets: 0,
    currentOverRuns: 0
  }));

  return {
    batTeamKey,
    bowlTeamKey,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
    openersSelected: false,
    strikerIdx: -1,
    nonStrikerIdx: -1,
    bowlerIdx: -1,
    thisOver: [],
    batsmen,
    bowlers
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, historyStack }));
  } catch (e) {
    // Ignore storage errors if quota exceeded
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.state) {
      state = parsed.state;
      historyStack = parsed.historyStack || [];
      document.getElementById('matchName').value = state.matchName || '';
      document.getElementById('teamAName').value = state.teamA.name || '';
      document.getElementById('teamBName').value = state.teamB.name || '';
      document.getElementById('totalOvers').value = state.totalOvers || 5;
      syncSetupPreview();
      if (state.innings.length > 0 && !state.matchOver) {
        document.getElementById('btnResumeHint').style.display = 'inline-flex';
      }
    }
  } catch (e) {
    // Ignore malformed storage
  }
}

function pushHistory() {
  historyStack.push(JSON.stringify(state));
  if (historyStack.length > 100) historyStack.shift();
}

function resetApp() {
  if (state.innings.length > 0 && !confirm('Start a new match? Current match data will be cleared.')) {
    return;
  }
  localStorage.removeItem(STORAGE_KEY);
  historyStack = [];
  state = {
    matchName: '',
    totalOvers: 5,
    teamA: { name: 'Team 1', players: [] },
    teamB: { name: 'Team 2', players: [] },
    currentInnings: 0,
    matchOver: false,
    innings: []
  };
  document.getElementById('matchName').value = '';
  document.getElementById('teamAName').value = '';
  document.getElementById('teamBName').value = '';
  document.getElementById('totalOvers').value = 5;
  document.getElementById('btnResumeHint').style.display = 'none';
  syncSetupPreview();
  showPage('setup');
}

// =========================================
// Navigation & Page 1 (Setup)
// =========================================
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (id === 'scoring') renderScoring();
  if (id === 'squads') renderSquads();
  if (id === 'result') renderResult();
}

function focusField(id) {
  const el = document.getElementById(id);
  if (el) el.focus();
}

function syncSetupPreview() {
  const m = document.getElementById('matchName').value.trim();
  const a = document.getElementById('teamAName').value.trim();
  const b = document.getElementById('teamBName').value.trim();
  const o = parseInt(document.getElementById('totalOvers').value, 10) || 5;
  document.getElementById('previewMatchName').textContent = m || 'Not set';
  document.getElementById('previewTeams').textContent = (a || b) ? `${a || 'Team 1'} vs ${b || 'Team 2'}` : 'Not set';
  document.getElementById('previewOvers').textContent = `${o} ${o === 1 ? 'Over' : 'Overs'}`;
}

function loadDemoData() {
  document.getElementById('matchName').value = 'Friendly Cup';
  document.getElementById('teamAName').value = 'Strikers XI';
  document.getElementById('teamBName').value = 'Challengers XI';
  document.getElementById('totalOvers').value = 2;

  state.teamA.players = [
    { name: 'Rohan Sharma', batStyle: 'Right-handed batsman', bowlStyle: 'Right-arm Off-break' },
    { name: 'Amit Verma', batStyle: 'Left-handed batsman', bowlStyle: 'None' },
    { name: 'Kunal Singh', batStyle: 'Right-handed batsman', bowlStyle: 'Right-arm Fast' },
    { name: 'Dev Patel', batStyle: 'Right-handed batsman', bowlStyle: 'Right-arm Leg-break' },
    { name: 'Sahil Mehta', batStyle: 'Left-handed batsman', bowlStyle: 'Left-arm Medium' }
  ];
  state.teamB.players = [
    { name: 'Vikram Rao', batStyle: 'Right-handed batsman', bowlStyle: 'Right-arm Fast' },
    { name: 'Arjun Nair', batStyle: 'Left-handed batsman', bowlStyle: 'Left-arm Orthodox' },
    { name: 'Neeraj Kumar', batStyle: 'Right-handed batsman', bowlStyle: 'Right-arm Medium' },
    { name: 'Tarun Gupta', batStyle: 'Right-handed batsman', bowlStyle: 'None' },
    { name: 'Manish Joshi', batStyle: 'Left-handed batsman', bowlStyle: 'Left-arm Fast' }
  ];
  syncSetupPreview();
  goToSquads();
}

function goToSquads() {
  const m = document.getElementById('matchName').value.trim();
  const a = document.getElementById('teamAName').value.trim();
  const b = document.getElementById('teamBName').value.trim();
  const o = parseInt(document.getElementById('totalOvers').value, 10);

  if (!a || !b) {
    alert('Please enter both Team 1 and Team 2 names.');
    return;
  }
  if (!o || o < 1) {
    alert('Please enter a valid number of overs (minimum 1).');
    return;
  }

  state.matchName = m || `${a} vs ${b}`;
  state.teamA.name = a;
  state.teamB.name = b;
  state.totalOvers = o;
  saveState();
  showPage('squads');
}

// =========================================
// Page 2 (Squads & Add Player Pop-up)
// =========================================
function switchSquadTab(tab) {
  activeSquadTab = tab;
  document.getElementById('tabTeamA').classList.toggle('active', tab === 'A');
  document.getElementById('tabTeamB').classList.toggle('active', tab === 'B');
  renderSquads();
}

function renderSquads() {
  document.getElementById('tabTeamA').textContent = `${state.teamA.name} (${state.teamA.players.length})`;
  document.getElementById('tabTeamB').textContent = `${state.teamB.name} (${state.teamB.players.length})`;

  const team = activeSquadTab === 'A' ? state.teamA : state.teamB;
  document.getElementById('activeSquadLabel').textContent = team.name;

  const list = document.getElementById('squadList');
  list.innerHTML = '';

  if (team.players.length === 0) {
    list.innerHTML = '<div class="muted" style="padding:12px 0; text-align:center;">No players added yet. Add at least 2 players per team.</div>';
    return;
  }

  team.players.forEach((p, idx) => {
    const card = document.createElement('div');
    card.className = 'player-card';
    card.innerHTML = `
      <div class="player-info">
        <div class="player-name">${escapeHtml(p.name)}</div>
        <div class="player-meta">${p.batStyle} · Bowling: ${p.bowlStyle}</div>
      </div>
      <button type="button" class="btn btn-sm" onclick="removePlayer(${idx})">Remove</button>
    `;
    list.appendChild(card);
  });
}

function openAddPlayerModal() {
  const team = activeSquadTab === 'A' ? state.teamA : state.teamB;
  document.getElementById('modalTeamTitle').textContent = team.name;
  document.getElementById('playerNameInput').value = '';
  document.querySelector('input[name="batStyle"][value="Right-handed batsman"]').checked = true;
  document.getElementById('bowlStyleSelect').value = 'None';
  document.getElementById('modalAddPlayer').classList.add('open');
  setTimeout(() => document.getElementById('playerNameInput').focus(), 50);
}

function saveNewPlayer() {
  const name = document.getElementById('playerNameInput').value.trim();
  if (!name) {
    alert('Please enter a player name.');
    return;
  }
  const batStyle = document.querySelector('input[name="batStyle"]:checked').value;
  const bowlStyle = document.getElementById('bowlStyleSelect').value;
  const team = activeSquadTab === 'A' ? state.teamA : state.teamB;

  team.players.push({ name, batStyle, bowlStyle });
  closeModal('modalAddPlayer');
  saveState();
  renderSquads();
}

function removePlayer(idx) {
  const team = activeSquadTab === 'A' ? state.teamA : state.teamB;
  team.players.splice(idx, 1);
  saveState();
  renderSquads();
}

function startMatchFromSquads() {
  if (state.teamA.players.length < 2 || state.teamB.players.length < 2) {
    alert('Both teams need at least 2 players to start scoring.');
    return;
  }
  historyStack = [];
  state.currentInnings = 0;
  state.matchOver = false;
  state.innings = [createEmptyInnings('A', 'B')];
  document.getElementById('btnResumeHint').style.display = 'inline-flex';
  saveState();
  showPage('scoring');
}

// =========================================
// Page 3 (Live Scoring & Cricket Rules)
// =========================================
function formatOvers(legalBalls) {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

function calcSR(runs, balls) {
  if (balls === 0) return '0.0';
  return ((runs / balls) * 100).toFixed(1);
}

function calcEco(runs, legalBalls) {
  if (legalBalls === 0) return '0.00';
  return (runs / (legalBalls / 6)).toFixed(2);
}

function currentInn() {
  return state.innings[state.currentInnings];
}

function renderScoring() {
  const inn = currentInn();
  if (!inn) return;

  const batTeam = inn.batTeamKey === 'A' ? state.teamA : state.teamB;
  document.getElementById('liveMatchTitle').textContent = state.matchName;
  document.getElementById('liveInningsLabel').textContent = state.currentInnings === 0 ? '1st Innings' : '2nd Innings';
  document.getElementById('liveBattingTeam').textContent = batTeam.name;
  document.getElementById('liveRuns').textContent = inn.runs;
  document.getElementById('liveWickets').textContent = inn.wickets;
  document.getElementById('liveOvers').textContent = formatOvers(inn.legalBalls);
  document.getElementById('liveMaxOvers').textContent = state.totalOvers;
  document.getElementById('liveCRR').textContent = calcEco(inn.runs, inn.legalBalls);

  // 2nd innings target banner
  const banner = document.getElementById('targetBanner');
  if (state.currentInnings === 1) {
    const target = state.innings[0].runs + 1;
    const need = Math.max(0, target - inn.runs);
    const ballsLeft = state.totalOvers * 6 - inn.legalBalls;
    const rrr = ballsLeft > 0 ? (need / (ballsLeft / 6)).toFixed(2) : '0.00';
    banner.style.display = 'flex';
    document.getElementById('targetText').textContent = `Target: ${target} · Need ${need} off ${ballsLeft} balls`;
    document.getElementById('rrrText').textContent = `RRR: ${rrr}`;
  } else {
    banner.style.display = 'none';
  }

  // This over pills
  const strip = document.getElementById('thisOverStrip');
  strip.innerHTML = '<span class="muted">This over:</span>';
  inn.thisOver.forEach(item => {
    const pill = document.createElement('span');
    pill.className = 'ball-pill';
    if (item.includes('W') && !item.includes('WD')) pill.classList.add('wicket');
    else if (item === '4' || item === '6') pill.classList.add('boundary');
    pill.textContent = item;
    strip.appendChild(pill);
  });

  // Active Batsmen
  const batBody = document.getElementById('liveBatsmenBody');
  batBody.innerHTML = '';
  if (inn.openersSelected === false) {
    batBody.innerHTML = '<tr><td colspan="6" class="muted">Select opening batsmen to begin</td></tr>';
  } else {
    [inn.strikerIdx, inn.nonStrikerIdx].forEach((bIdx, pos) => {
      const b = inn.batsmen[bIdx];
      if (!b) return;
      const tr = document.createElement('tr');
      const dot = pos === 0 ? '<span class="striker-dot"></span>' : '';
      tr.innerHTML = `
        <td>${dot}<strong>${escapeHtml(b.name)}</strong></td>
        <td class="num">${b.runs}</td>
        <td class="num">${b.balls}</td>
        <td class="num">${b.fours}</td>
        <td class="num">${b.sixes}</td>
        <td class="num">${calcSR(b.runs, b.balls)}</td>
      `;
      batBody.appendChild(tr);
    });
  }

  // Active Bowler
  const bowlBody = document.getElementById('liveBowlerBody');
  if (inn.openersSelected === false) {
    bowlBody.innerHTML = '<tr><td colspan="6" class="muted">Select opening bowler to begin</td></tr>';
    openOpenersModal();
  } else {
    const bw = inn.bowlers[inn.bowlerIdx];
    bowlBody.innerHTML = bw ? `
      <tr>
        <td><strong>${escapeHtml(bw.name)}</strong> <span class="muted">${bw.bowlStyle !== 'None' ? '(' + bw.bowlStyle + ')' : ''}</span></td>
        <td class="num">${formatOvers(bw.legalBalls)}</td>
        <td class="num">${bw.maidens}</td>
        <td class="num">${bw.runsConceded}</td>
        <td class="num">${bw.wickets}</td>
        <td class="num">${calcEco(bw.runsConceded, bw.legalBalls)}</td>
      </tr>
    ` : '';
  }
}

// =========================================
// Select Opening Batsmen & Bowler Modal
// =========================================
function fillPlayerPlaceholder(selectEl, text) {
  selectEl.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = text;
  placeholder.selected = true;
  placeholder.disabled = true;
  selectEl.appendChild(placeholder);
}

function openOpenersModal() {
  const inn = currentInn();
  if (!inn) return;

  const batTeam = inn.batTeamKey === 'A' ? state.teamA : state.teamB;
  const bowlTeam = inn.bowlTeamKey === 'A' ? state.teamA : state.teamB;

  document.getElementById('openersModalTitle').textContent =
    state.currentInnings === 0
      ? '1st Innings — Select Openers & Bowler'
      : '2nd Innings — Select Openers & Bowler';
  document.getElementById('openersModalDesc').textContent =
    `${batTeam.name} batting · ${bowlTeam.name} bowling`;

  // Show Back button only before the 1st innings starts
  document.getElementById('btnBackToSquads').style.display =
    state.currentInnings === 0 && inn.legalBalls === 0 ? 'inline-flex' : 'none';

  const strikerSel = document.getElementById('openerStrikerSelect');
  const nonStrikerSel = document.getElementById('openerNonStrikerSelect');
  const bowlerSel = document.getElementById('openerBowlerSelect');

  fillPlayerPlaceholder(strikerSel, '-- Select striker --');
  fillPlayerPlaceholder(nonStrikerSel, '-- Select non-striker --');
  fillPlayerPlaceholder(bowlerSel, '-- Select opening bowler --');

  inn.batsmen.forEach((b, idx) => {
    const batStyle = batTeam.players[idx] ? batTeam.players[idx].batStyle : '';
    const handTag = batStyle.startsWith('Left') ? 'LHB' : 'RHB';

    const opt1 = document.createElement('option');
    opt1.value = idx;
    opt1.textContent = `${b.name} (${handTag})`;
    strikerSel.appendChild(opt1);

    const opt2 = document.createElement('option');
    opt2.value = idx;
    opt2.textContent = `${b.name} (${handTag})`;
    nonStrikerSel.appendChild(opt2);
  });

  inn.bowlers.forEach((bw, idx) => {
    const opt = document.createElement('option');
    opt.value = idx;
    const styleText = bw.bowlStyle && bw.bowlStyle !== 'None' ? bw.bowlStyle : 'Non-bowler';
    opt.textContent = `${bw.name} (${styleText})`;
    bowlerSel.appendChild(opt);
  });

  document.getElementById('modalOpeners').classList.add('open');
}

function confirmOpeners() {
  const sVal = document.getElementById('openerStrikerSelect').value;
  const nsVal = document.getElementById('openerNonStrikerSelect').value;
  const bwVal = document.getElementById('openerBowlerSelect').value;

  if (sVal === '' || nsVal === '' || bwVal === '') {
    alert('Please select a striker, non-striker, and opening bowler.');
    return;
  }

  const strikerIdx = parseInt(sVal, 10);
  const nonStrikerIdx = parseInt(nsVal, 10);
  const bowlerIdx = parseInt(bwVal, 10);

  if (strikerIdx === nonStrikerIdx) {
    alert('Striker and Non-Striker must be two different players.');
    return;
  }

  const inn = currentInn();
  inn.strikerIdx = strikerIdx;
  inn.nonStrikerIdx = nonStrikerIdx;
  inn.bowlerIdx = bowlerIdx;
  inn.openersSelected = true;

  closeModal('modalOpeners');
  saveState();
  renderScoring();
}

function cancelOpenersToSquads() {
  closeModal('modalOpeners');
  showPage('squads');
}

function ensureOpenersSelected() {
  const inn = currentInn();
  if (!inn) return false;
  if (inn.openersSelected === false) {
    openOpenersModal();
    return false;
  }
  return true;
}

function swapStrike() {
  if (!ensureOpenersSelected()) return;
  const inn = currentInn();
  pushHistory();
  const tmp = inn.strikerIdx;
  inn.strikerIdx = inn.nonStrikerIdx;
  inn.nonStrikerIdx = tmp;
  saveState();
  renderScoring();
}

function undoBall() {
  if (historyStack.length === 0) {
    alert('Nothing to undo.');
    return;
  }
  closeModal('modalOpeners');
  closeModal('modalBowler');
  state = JSON.parse(historyStack.pop());
  saveState();
  if (state.matchOver) {
    showPage('result');
  } else {
    renderScoring();
  }
}

function recordBall(runs, type) {
  if (!ensureOpenersSelected()) return;
  const inn = currentInn();
  if (state.matchOver) return;

  pushHistory();
  const striker = inn.batsmen[inn.strikerIdx];
  const bowler = inn.bowlers[inn.bowlerIdx];
  let legalDelivery = false;

  if (type === 'normal') {
    legalDelivery = true;
    inn.runs += runs;
    inn.legalBalls += 1;
    striker.runs += runs;
    striker.balls += 1;
    if (runs === 4) striker.fours += 1;
    if (runs === 6) striker.sixes += 1;
    bowler.runsConceded += runs;
    bowler.currentOverRuns += runs;
    bowler.legalBalls += 1;
    inn.thisOver.push(String(runs));
    if (runs % 2 === 1) rotateStrike(inn);
  } else if (type === 'wide') {
    const total = 1 + runs;
    inn.runs += total;
    inn.extras.wide += total;
    bowler.runsConceded += total;
    bowler.currentOverRuns += total;
    inn.thisOver.push(runs > 0 ? `WD+${runs}` : 'WD');
    if (runs % 2 === 1) rotateStrike(inn);
  } else if (type === 'noball') {
    const total = 1 + runs;
    inn.runs += total;
    inn.extras.noball += 1;
    striker.runs += runs;
    striker.balls += 1; // Ball faced on no-ball is commonly tracked
    if (runs === 4) striker.fours += 1;
    if (runs === 6) striker.sixes += 1;
    bowler.runsConceded += total;
    bowler.currentOverRuns += total;
    inn.thisOver.push(runs > 0 ? `NB+${runs}` : 'NB');
    if (runs % 2 === 1) rotateStrike(inn);
  } else if (type === 'bye') {
    legalDelivery = true;
    inn.runs += runs;
    inn.legalBalls += 1;
    inn.extras.bye += runs;
    striker.balls += 1;
    bowler.legalBalls += 1;
    inn.thisOver.push(runs > 0 ? `B${runs}` : 'B');
    if (runs % 2 === 1) rotateStrike(inn);
  } else if (type === 'legbye') {
    legalDelivery = true;
    inn.runs += runs;
    inn.legalBalls += 1;
    inn.extras.legbye += runs;
    striker.balls += 1;
    bowler.legalBalls += 1;
    inn.thisOver.push(runs > 0 ? `LB${runs}` : 'LB');
    if (runs % 2 === 1) rotateStrike(inn);
  }

  if (checkInningsCompletion(inn, legalDelivery, bowler)) return;

  saveState();
  renderScoring();
}

function rotateStrike(inn) {
  const tmp = inn.strikerIdx;
  inn.strikerIdx = inn.nonStrikerIdx;
  inn.nonStrikerIdx = tmp;
}

function checkInningsCompletion(inn, legalDelivery, bowler) {
  // Check 2nd innings target chased
  if (state.currentInnings === 1 && inn.runs > state.innings[0].runs) {
    state.matchOver = true;
    document.getElementById('btnResumeHint').style.display = 'none';
    saveState();
    showPage('result');
    return true;
  }

  // Check all out
  const maxWickets = inn.batsmen.length - 1;
  if (inn.wickets >= maxWickets) {
    advanceInningsOrFinish();
    return true;
  }

  // Check over completed
  if (legalDelivery && inn.legalBalls % 6 === 0) {
    if (bowler.currentOverRuns === 0) {
      bowler.maidens += 1;
    }
    bowler.currentOverRuns = 0;
    inn.thisOver = [];
    rotateStrike(inn);

    if (inn.legalBalls >= state.totalOvers * 6) {
      advanceInningsOrFinish();
      return true;
    } else {
      openBowlerModal();
      saveState();
      renderScoring();
      return true;
    }
  }
  return false;
}

function advanceInningsOrFinish() {
  if (state.currentInnings === 0) {
    state.currentInnings = 1;
    state.innings.push(createEmptyInnings('B', 'A'));
    alert(`1st Innings Complete! Target for ${state.teamB.name}: ${state.innings[0].runs + 1}`);
    saveState();
    renderScoring();
  } else {
    state.matchOver = true;
    document.getElementById('btnResumeHint').style.display = 'none';
    saveState();
    showPage('result');
  }
}

function endCurrentInningsManually() {
  if (!confirm('End the current innings now?')) return;
  pushHistory();
  advanceInningsOrFinish();
}

// Extras Modal
function openExtraModal(type) {
  if (!ensureOpenersSelected()) return;
  pendingExtraType = type;
  const titles = { wide: 'Wide Ball (+1 extra)', noball: 'No Ball (+1 extra)', bye: 'Byes', legbye: 'Leg Byes' };
  document.getElementById('extraModalTitle').textContent = titles[type] || 'Extra';
  document.getElementById('modalExtra').classList.add('open');
}

function confirmExtra(runs) {
  closeModal('modalExtra');
  recordBall(runs, pendingExtraType);
}

// Wicket Modal
function openWicketModal() {
  if (!ensureOpenersSelected()) return;
  const inn = currentInn();
  const outSel = document.getElementById('outBatsmanSelect');
  const nextSel = document.getElementById('nextBatsmanSelect');
  outSel.innerHTML = '';
  nextSel.innerHTML = '';

  [inn.strikerIdx, inn.nonStrikerIdx].forEach(idx => {
    const b = inn.batsmen[idx];
    if (b) {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = b.name;
      outSel.appendChild(opt);
    }
  });

  let hasNext = false;
  inn.batsmen.forEach((b, idx) => {
    if (!b.out && idx !== inn.strikerIdx && idx !== inn.nonStrikerIdx) {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = b.name;
      nextSel.appendChild(opt);
      hasNext = true;
    }
  });

  if (!hasNext) {
    const opt = document.createElement('option');
    opt.value = '-1';
    opt.textContent = 'No batsmen left (All Out)';
    nextSel.appendChild(opt);
  }

  document.getElementById('modalWicket').classList.add('open');
}

function confirmWicket() {
  const inn = currentInn();
  pushHistory();
  const dismissal = document.getElementById('wicketType').value;
  const outIdx = parseInt(document.getElementById('outBatsmanSelect').value, 10);
  const nextIdx = parseInt(document.getElementById('nextBatsmanSelect').value, 10);
  const bowler = inn.bowlers[inn.bowlerIdx];

  inn.legalBalls += 1;
  inn.wickets += 1;
  bowler.legalBalls += 1;
  if (dismissal !== 'Run Out') bowler.wickets += 1;

  const outBat = inn.batsmen[outIdx];
  outBat.out = true;
  outBat.balls += 1;
  outBat.dismissal = dismissal === 'Run Out' ? 'run out' : `${dismissal.toLowerCase()} b ${bowler.name}`;

  inn.thisOver.push('W');
  closeModal('modalWicket');

  if (nextIdx !== -1) {
    if (inn.strikerIdx === outIdx) inn.strikerIdx = nextIdx;
    else inn.nonStrikerIdx = nextIdx;
  }

  if (checkInningsCompletion(inn, true, bowler)) return;

  saveState();
  renderScoring();
}

// New Bowler Modal
function openBowlerModal() {
  const inn = currentInn();
  const sel = document.getElementById('newBowlerSelect');
  fillPlayerPlaceholder(sel, '-- Select next bowler --');
  inn.bowlers.forEach((bw, idx) => {
    const opt = document.createElement('option');
    opt.value = idx;
    const styleText = bw.bowlStyle && bw.bowlStyle !== 'None' ? bw.bowlStyle : 'Non-bowler';
    opt.textContent = `${bw.name} (${styleText} · ${formatOvers(bw.legalBalls)} ov, ${bw.wickets} wkt)`;
    if (idx === inn.bowlerIdx && inn.bowlers.length > 1) {
      opt.disabled = true;
    }
    sel.appendChild(opt);
  });
  document.getElementById('modalBowler').classList.add('open');
}

function confirmNewBowler() {
  const val = document.getElementById('newBowlerSelect').value;
  if (val === '') {
    alert('Please select a bowler for the next over.');
    return;
  }
  const inn = currentInn();
  inn.bowlerIdx = parseInt(val, 10);
  closeModal('modalBowler');
  saveState();
  renderScoring();
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function viewScorecardFromLive() {
  showPage('result');
}

// =========================================
// Page 4 (Result & Full Scorecard)
// =========================================
function renderResult() {
  document.getElementById('resultMatchName').textContent = state.matchName;
  document.getElementById('btnBackToLive').style.display = state.matchOver ? 'none' : 'inline-flex';

  const inn1 = state.innings[0];
  const inn2 = state.innings[1];
  let summary = 'Match In Progress';
  let margin = '';

  if (state.matchOver && inn1 && inn2) {
    if (inn2.runs > inn1.runs) {
      const wktsLeft = (inn2.batsmen.length - 1) - inn2.wickets;
      summary = `${state.teamB.name} won by ${wktsLeft} ${wktsLeft === 1 ? 'wicket' : 'wickets'}`;
      margin = `Chased ${inn1.runs + 1} in ${formatOvers(inn2.legalBalls)} overs`;
    } else if (inn1.runs > inn2.runs) {
      const runDiff = inn1.runs - inn2.runs;
      summary = `${state.teamA.name} won by ${runDiff} ${runDiff === 1 ? 'run' : 'runs'}`;
      margin = `Defended ${inn1.runs} runs`;
    } else {
      summary = 'Match Tied';
      margin = `Both teams finished on ${inn1.runs} runs`;
    }
  }

  document.getElementById('resultSummary').textContent = summary;
  document.getElementById('resultMargin').textContent = margin;

  const container = document.getElementById('scorecardContainer');
  container.innerHTML = '';

  state.innings.forEach((inn, idx) => {
    const batTeam = inn.batTeamKey === 'A' ? state.teamA : state.teamB;
    const card = document.createElement('div');
    card.className = 'card';

    const totalExtras = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
    const batRows = inn.batsmen
      .filter(b => b.balls > 0 || b.out || inn.batsmen.indexOf(b) === inn.strikerIdx || inn.batsmen.indexOf(b) === inn.nonStrikerIdx)
      .map(b => `
        <tr>
          <td>
            <strong>${escapeHtml(b.name)}</strong>
            <div class="muted" style="font-size:0.74rem;">${escapeHtml(b.dismissal)}</div>
          </td>
          <td class="num">${b.runs}</td>
          <td class="num">${b.balls}</td>
          <td class="num">${b.fours}</td>
          <td class="num">${b.sixes}</td>
          <td class="num">${calcSR(b.runs, b.balls)}</td>
        </tr>
      `).join('');

    const bowlRows = inn.bowlers
      .filter(bw => bw.legalBalls > 0 || bw.runsConceded > 0)
      .map(bw => `
        <tr>
          <td><strong>${escapeHtml(bw.name)}</strong></td>
          <td class="num">${formatOvers(bw.legalBalls)}</td>
          <td class="num">${bw.maidens}</td>
          <td class="num">${bw.runsConceded}</td>
          <td class="num">${bw.wickets}</td>
          <td class="num">${calcEco(bw.runsConceded, bw.legalBalls)}</td>
        </tr>
      `).join('');

    card.innerHTML = `
      <div class="card-title">
        <span>${idx + 1}${idx === 0 ? 'st' : 'nd'} Innings — ${escapeHtml(batTeam.name)}</span>
        <span>${inn.runs}/${inn.wickets} (${formatOvers(inn.legalBalls)} ov)</span>
      </div>
      <div class="table-scroll">
        <table class="stats-table">
          <thead>
            <tr>
              <th>Batsman</th>
              <th class="num">R</th>
              <th class="num">B</th>
              <th class="num">4s</th>
              <th class="num">6s</th>
              <th class="num">SR</th>
            </tr>
          </thead>
          <tbody>${batRows || '<tr><td colspan="6" class="muted">No batsmen selected yet</td></tr>'}</tbody>
        </table>
      </div>
      <div class="muted" style="margin-top:8px; font-size:0.78rem;">
        Extras: ${totalExtras} (WD ${inn.extras.wide}, NB ${inn.extras.noball}, B ${inn.extras.bye}, LB ${inn.extras.legbye})
      </div>
      <div class="divider"></div>
      <div class="table-scroll">
        <table class="stats-table">
          <thead>
            <tr>
              <th>Bowler</th>
              <th class="num">O</th>
              <th class="num">M</th>
              <th class="num">R</th>
              <th class="num">W</th>
              <th class="num">ECO</th>
            </tr>
          </thead>
          <tbody>${bowlRows || '<tr><td colspan="6" class="muted">No overs bowled</td></tr>'}</tbody>
        </table>
      </div>
    `;
    container.appendChild(card);
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// =========================================
// Hide "Download APK" Card Inside the App
// =========================================
function isRunningInsideApp() {
  const ua = navigator.userAgent || '';
  const isAndroidWebView = /; wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/[\d.]+/i.test(ua));
  const isApkShell = !!(window.AndroidApp || window.FreeApp || window.__fhtaWeb || window.__fhtaEarly);
  const isStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  const isIosStandalone = window.navigator.standalone === true;
  const isLocalAsset = window.location.protocol === 'file:' || window.location.hostname === 'appassets.androidplatform.net';

  return isAndroidWebView || isApkShell || isStandalone || isIosStandalone || isLocalAsset;
}

function updateApkCardVisibility() {
  const card = document.getElementById('apkDownloadCard');
  if (!card) return;
  card.style.display = isRunningInsideApp() ? 'none' : 'flex';
}

// Initialize on load
loadState();
updateApkCardVisibility();
window.addEventListener('load', updateApkCardVisibility);
