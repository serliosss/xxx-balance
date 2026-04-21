const tg = window.Telegram.WebApp;
tg.expand();

// Конфигурация
const API_BASE = 'https://your-api-domain.com';  // замените на URL вашего API (FastAPI)

let initData = tg.initData || '';
let chartInstance = null;
let currentChartType = 'tokens';

// Вспомогательные функции
function formatNumber(num, decimals = 0) {
    return Number(num).toLocaleString('ru-RU', { maximumFractionDigits: decimals });
}

function formatMoney(num, currency = 'USD') {
    if (currency === 'USD') return '$' + formatNumber(num, 2);
    if (currency === 'RUB') return formatNumber(num, 2) + ' ₽';
    return formatNumber(num, 2);
}

function getAuthHeaders() {
    return {
        'Authorization': `Bearer ${initData}`,
        'Content-Type': 'application/json'
    };
}

// Проверка доступа
async function validateAccess() {
    try {
        const resp = await fetch(`${API_BASE}/api/validate`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        if (!resp.ok) {
            tg.showAlert('Доступ запрещён');
            tg.close();
            return false;
        }
        return true;
    } catch (e) {
        tg.showAlert('Ошибка соединения');
        return false;
    }
}

// Загрузка данных за сегодня
async function loadToday() {
    const resp = await fetch(`${API_BASE}/api/today`, { headers: getAuthHeaders() });
    const data = await resp.json();
    document.getElementById('today-date').textContent = new Date().toLocaleDateString('ru-RU');
    document.getElementById('today-tokens').textContent = formatNumber(data.total_tokens, 2);
    document.getElementById('today-usd').textContent = formatMoney(data.total_usd, 'USD');
    document.getElementById('today-rub').textContent = formatMoney(data.total_rub, 'RUB');
    document.getElementById('today-subs').textContent = formatNumber(data.subs_strip + data.subs_chatur);
    document.getElementById('balance-total').textContent = formatNumber(data.balance_total, 2) + ' тк';

    // Заполним форму редактирования текущими значениями
    document.getElementById('form-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('form-strip-in').value = data.strip_in;
    document.getElementById('form-chatur-cum').value = data.chatur_cum;
    document.getElementById('form-strip-score').value = data.strip_score;
    document.getElementById('form-subs-strip').value = data.subs_strip;
    document.getElementById('form-subs-chatur').value = data.subs_chatur;
}

// Период
async function loadPeriod(start, end) {
    const resp = await fetch(`${API_BASE}/api/period?start=${start}&end=${end}`, { headers: getAuthHeaders() });
    const data = await resp.json();
    document.getElementById('period-tokens').textContent = formatNumber(data.total_tokens || 0, 2);
    document.getElementById('period-usd').textContent = formatMoney(data.total_usd || 0, 'USD');
    document.getElementById('period-rub').textContent = formatMoney(data.total_rub || 0, 'RUB');
    document.getElementById('period-subs').textContent = formatNumber((data.strip_subs_last || 0) + (data.ch_subs_last || 0));
}

// График
async function loadChart(kind, start, end) {
    const resp = await fetch(`${API_BASE}/api/chart?kind=${kind}&start=${start}&end=${end}`, { headers: getAuthHeaders() });
    const data = await resp.json();
    const ctx = document.getElementById('mainChart').getContext('2d');
    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.labels,
            datasets: [{
                label: kind,
                data: data.values,
                borderColor: '#3b82f6',
                tension: 0.2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { display: false }
            }
        }
    });
}

// Сохранение дня
async function saveDay(formData) {
    const payload = {
        date: formData.date,
        strip_in: parseFloat(formData.strip_in),
        chatur_cum: parseFloat(formData.chatur_cum),
        strip_score: parseFloat(formData.strip_score),
        subs_strip: parseFloat(formData.subs_strip),
        subs_chatur: parseFloat(formData.subs_chatur)
    };
    const resp = await fetch(`${API_BASE}/api/day`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
    });
    if (resp.ok) {
        tg.showAlert('Данные сохранены');
        loadToday();
        loadPeriod(getDefaultStart(), getDefaultEnd());
        loadChart(currentChartType, getDefaultStart(), getDefaultEnd());
    } else {
        tg.showAlert('Ошибка сохранения');
    }
}

// Утилиты дат
function getDefaultStart() {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split('T')[0];
}
function getDefaultEnd() {
    const d = new Date();
    return d.toISOString().split('T')[0];
}

// Инициализация
(async () => {
    if (!await validateAccess()) return;

    // Установка начальных дат
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('period-start').value = getDefaultStart();
    document.getElementById('period-end').value = today;

    await loadToday();
    await loadPeriod(getDefaultStart(), today);
    await loadChart('tokens', getDefaultStart(), today);

    // Обработчики
    document.getElementById('btn-edit-today').addEventListener('click', () => {
        document.getElementById('edit-form').classList.remove('hidden');
    });
    document.getElementById('btn-cancel-edit').addEventListener('click', () => {
        document.getElementById('edit-form').classList.add('hidden');
    });
    document.getElementById('day-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = Object.fromEntries(new FormData(e.target));
        await saveDay(formData);
        document.getElementById('edit-form').classList.add('hidden');
    });

    document.getElementById('btn-period-show').addEventListener('click', () => {
        const start = document.getElementById('period-start').value;
        const end = document.getElementById('period-end').value;
        loadPeriod(start, end);
        loadChart(currentChartType, start, end);
    });

    document.querySelectorAll('.quick-periods button').forEach(btn => {
        btn.addEventListener('click', () => {
            const days = parseInt(btn.dataset.days);
            const end = new Date();
            const start = new Date();
            start.setDate(end.getDate() - days + 1);
            document.getElementById('period-start').value = start.toISOString().split('T')[0];
            document.getElementById('period-end').value = end.toISOString().split('T')[0];
            loadPeriod(start.toISOString().split('T')[0], end.toISOString().split('T')[0]);
            loadChart(currentChartType, start.toISOString().split('T')[0], end.toISOString().split('T')[0]);
        });
    });

    document.getElementById('btn-site-show').addEventListener('click', () => {
        const site = document.getElementById('site-select').value;
        const start = document.getElementById('period-start').value;
        const end = document.getElementById('period-end').value;
        // API для конкретного сайта — используем period и фильтруем на фронте
        fetch(`${API_BASE}/api/period?start=${start}&end=${end}`, { headers: getAuthHeaders() })
            .then(r => r.json())
            .then(data => {
                if (site === 'strip') {
                    document.getElementById('site-tokens').textContent = formatNumber(data.strip_tokens || 0, 2);
                    document.getElementById('site-usd').textContent = formatMoney(data.strip_usd || 0, 'USD');
                    document.getElementById('site-rub').textContent = formatMoney(data.strip_rub || 0, 'RUB');
                    document.getElementById('site-subs').textContent = formatNumber(data.strip_subs_last || 0);
                } else {
                    document.getElementById('site-tokens').textContent = formatNumber(data.ch_tokens || 0, 2);
                    document.getElementById('site-usd').textContent = formatMoney(data.ch_usd || 0, 'USD');
                    document.getElementById('site-rub').textContent = formatMoney(data.ch_rub || 0, 'RUB');
                    document.getElementById('site-subs').textContent = formatNumber(data.ch_subs_last || 0);
                }
            });
    });

    // Вкладки графиков
    document.querySelectorAll('.chart-tabs button').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.chart-tabs button').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentChartType = btn.dataset.chart;
            loadChart(currentChartType, document.getElementById('period-start').value, document.getElementById('period-end').value);
        });
    });

    // Меню
    document.getElementById('menu-toggle').addEventListener('click', () => {
        document.getElementById('menu').classList.toggle('hidden');
    });

    document.getElementById('nav-settings').addEventListener('click', async (e) => {
        e.preventDefault();
        document.getElementById('settings-panel').classList.remove('hidden');
        const resp = await fetch(`${API_BASE}/api/settings/reset_dates`, { headers: getAuthHeaders() });
        const dates = await resp.json();
        document.getElementById('reset-strip-date').textContent = dates.strip;
        document.getElementById('reset-chatur-date').textContent = dates.chatur;
    });

    document.getElementById('btn-reset-strip').addEventListener('click', async () => {
        await fetch(`${API_BASE}/api/settings/reset`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ site: 'strip' })
        });
        tg.showAlert('Остаток Стрип сброшен');
    });

    document.getElementById('btn-reset-chatur').addEventListener('click', async () => {
        await fetch(`${API_BASE}/api/settings/reset`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ site: 'chatur' })
        });
        tg.showAlert('Остаток Чатур сброшен');
    });

    document.getElementById('btn-wipe-all').addEventListener('click', async () => {
        if (confirm('Удалить все данные безвозвратно?')) {
            await fetch(`${API_BASE}/api/settings/wipe`, { method: 'POST', headers: getAuthHeaders() });
            tg.showAlert('Все данные очищены');
        }
    });

    document.getElementById('nav-export').addEventListener('click', (e) => {
        e.preventDefault();
        const start = document.getElementById('period-start').value;
        const end = document.getElementById('period-end').value;
        window.open(`${API_BASE}/api/export?start=${start}&end=${end}`, '_blank');
    });

    document.getElementById('nav-home').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('settings-panel').classList.add('hidden');
    });
})();