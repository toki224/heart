// ── データ管理 ──────────────────────────────────────────
const STORAGE_KEY = 'kibun_records';

function loadRecords() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
}

function saveRecords(records) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

// ── 定数 ────────────────────────────────────────────────
const MOOD_INFO = {
  5: { label: '最高',           emoji: '😄', color: '#4caf50' },
  4: { label: 'いい感じ',       emoji: '🙂', color: '#8bc34a' },
  3: { label: 'ふつう',         emoji: '😐', color: '#ffc107' },
  2: { label: 'ちょっとしんどい', emoji: '😔', color: '#ff9800' },
  1: { label: 'かなりしんどい',  emoji: '😞', color: '#f44336' },
};

// ── 状態 ────────────────────────────────────────────────
let selectedMood = null;
let selectedTags = new Set();
let chartInstance = null;
let currentRange = 7;

// ── 初期化 ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initDatePicker();
  setupTabs();
  setupMoodButtons();
  setupTagButtons();
  setupSaveButton();
  setupRangeButtons();
  setupListFilters();
  renderList();
  renderGraph();
});

function initDatePicker() {
  const input = document.getElementById('record-date');
  input.value = todayStr();
  input.max = todayStr();
  document.getElementById('today-btn').addEventListener('click', () => {
    input.value = todayStr();
  });
}

// ── タブ ────────────────────────────────────────────────
function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'list') renderList();
      if (btn.dataset.tab === 'graph') renderGraph();
    });
  });
}

// ── 気分ボタン ───────────────────────────────────────────
function setupMoodButtons() {
  document.querySelectorAll('.mood-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedMood = parseInt(btn.dataset.value);
      document.getElementById('save-btn').disabled = false;
    });
  });
}

// ── タグボタン ───────────────────────────────────────────
function setupTagButtons() {
  document.querySelectorAll('.tag-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      if (selectedTags.has(tag)) {
        selectedTags.delete(tag);
        btn.classList.remove('selected');
      } else {
        selectedTags.add(tag);
        btn.classList.add('selected');
      }
    });
  });
}

// ── 保存 ────────────────────────────────────────────────
function setupSaveButton() {
  document.getElementById('save-btn').addEventListener('click', () => {
    if (!selectedMood) return;

    const records = loadRecords();
    const date = document.getElementById('record-date').value || todayStr();

    // 同じ日の記録があれば上書き
    const idx = records.findIndex(r => r.date === date);
    const entry = {
      date,
      mood: selectedMood,
      tags: [...selectedTags],
      memo: document.getElementById('memo').value.trim(),
    };

    if (idx >= 0) records[idx] = entry;
    else records.push(entry);

    saveRecords(records);

    // リセット
    document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
    document.querySelectorAll('.tag-btn').forEach(b => b.classList.remove('selected'));
    document.getElementById('memo').value = '';
    selectedMood = null;
    selectedTags.clear();
    document.getElementById('save-btn').disabled = true;

    const msg = document.getElementById('save-msg');
    msg.textContent = '✅ 保存しました！';
    setTimeout(() => msg.textContent = '', 2000);
  });
}

// ── 一覧 ────────────────────────────────────────────────
let filterMood = 'all';
let filterKeyword = '';

function setupListFilters() {
  document.querySelectorAll('.filter-mood-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-mood-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      filterMood = btn.dataset.mood;
      renderList();
    });
  });

  document.getElementById('search-input').addEventListener('input', e => {
    filterKeyword = e.target.value.trim().toLowerCase();
    renderList();
  });
}

function renderList() {
  let records = loadRecords().slice().reverse();

  if (filterMood !== 'all') {
    records = records.filter(r => r.mood === parseInt(filterMood));
  }

  if (filterKeyword) {
    records = records.filter(r =>
      (r.memo && r.memo.toLowerCase().includes(filterKeyword)) ||
      (r.tags && r.tags.some(t => t.toLowerCase().includes(filterKeyword)))
    );
  }

  const container = document.getElementById('record-list');

  if (records.length === 0) {
    container.innerHTML = '<p class="empty-msg">該当する記録がありません</p>';
    return;
  }

  container.innerHTML = records.map(r => {
    const info = MOOD_INFO[r.mood];
    const tags = r.tags.map(t => `<span class="record-tag">${t}</span>`).join('');
    const memo = r.memo ? `<p class="record-memo">${escapeHtml(r.memo)}</p>` : '';
    return `
      <div class="record-item mood-${r.mood}">
        <span class="record-emoji">${info.emoji}</span>
        <div class="record-info">
          <p class="record-date">${formatDate(r.date)}</p>
          <p class="record-mood-label">${info.label}</p>
          ${tags ? `<div class="record-tags">${tags}</div>` : ''}
          ${memo}
        </div>
      </div>`;
  }).join('');
}

// ── グラフ ───────────────────────────────────────────────
function setupRangeButtons() {
  document.querySelectorAll('.range-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.range-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentRange = parseInt(btn.dataset.range);
      renderGraph();
    });
  });
}

function renderGraph() {
  const records = loadRecords();
  const days = buildDayRange(currentRange);

  const labels = days.map(d => {
    const [, m, day] = d.split('-');
    return `${parseInt(m)}/${parseInt(day)}`;
  });

  const dayRecords = days.map(d => records.find(rec => rec.date === d) || null);
  const data = dayRecords.map(r => r ? r.mood : null);
  const memos = dayRecords.map(r => r ? r.memo : '');

  const colors = data.map(v => v ? MOOD_INFO[v].color : 'transparent');

  // 統計
  const filled = data.filter(v => v !== null);
  renderStats(filled, records);

  // グラフ描画
  const ctx = document.getElementById('mood-chart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: '気分',
        data,
        borderColor: '#f48fb1',
        backgroundColor: 'rgba(249,168,201,0.15)',
        pointBackgroundColor: colors,
        pointBorderColor: colors,
        pointRadius: 6,
        pointHoverRadius: 8,
        tension: 0.3,
        fill: true,
        spanGaps: true,
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: {
          min: 0.5, max: 5.5,
          ticks: {
            stepSize: 1,
            callback: v => {
              const labels = { 1: 'かなりしんどい', 2: 'ちょっとしんどい', 3: 'ふつう', 4: 'いい感じ', 5: '最高' };
              return labels[v] ?? '';
            },
          }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => {
              const v = ctx.raw;
              return v ? `${MOOD_INFO[v].emoji} ${MOOD_INFO[v].label}` : 'データなし';
            },
            afterLabel: ctx => {
              const memo = memos[ctx.dataIndex];
              return memo ? `📝 ${memo}` : '';
            }
          }
        }
      }
    }
  });
}

function renderStats(filled, allRecords) {
  const container = document.getElementById('stats');
  if (filled.length === 0) {
    container.innerHTML = '';
    return;
  }

  const avg = (filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(1);

  // トレンド：前半と後半の平均を比較
  let trendHtml = '';
  if (filled.length >= 4) {
    const half = Math.floor(filled.length / 2);
    const first = filled.slice(0, half).reduce((a, b) => a + b, 0) / half;
    const last  = filled.slice(-half).reduce((a, b) => a + b, 0) / half;
    const diff = last - first;
    if (diff > 0.3)       trendHtml = '<span class="trend-up">↑ 上がってる</span>';
    else if (diff < -0.3) trendHtml = '<span class="trend-down">↓ 下がってる</span>';
    else                  trendHtml = '<span class="trend-flat">→ 横ばい</span>';
  }

  container.innerHTML = `
    <div class="stat-card">
      <div class="stat-label">平均気分</div>
      <div class="stat-value">${avg}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">記録日数</div>
      <div class="stat-value">${filled.length}</div>
    </div>
    ${trendHtml ? `<div class="stat-card"><div class="stat-label">トレンド</div><div class="stat-value" style="font-size:1rem">${trendHtml}</div></div>` : ''}
  `;
}

// ── ユーティリティ ───────────────────────────────────────
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function buildDayRange(days) {
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    result.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`);
  }
  return result;
}

function formatDate(str) {
  const [y, m, d] = str.split('-');
  const date = new Date(y, m-1, d);
  return `${y}年${parseInt(m)}月${parseInt(d)}日（${['日','月','火','水','木','金','土'][date.getDay()]}）`;
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
