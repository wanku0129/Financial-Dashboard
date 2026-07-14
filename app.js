// 财务看板 - JavaScript实现

// Supabase 配置
const SUPABASE_URL = 'https://tpzyluhwbsmierukctfv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRwenlsdWh3YnNtaWVydWtjdGZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI1MjExMzAsImV4cCI6MjA4ODA5NzEzMH0.SYNjZ2yfXMGvxFd-RFB9FdhL7ZRHuySkVksA4_tE0UU';
let supabaseClient = null;

// 初始化 Supabase 客户端
function initSupabase() {
    try {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        console.log('Supabase 客户端初始化成功');
    } catch (error) {
        console.error('Supabase 初始化失败:', error);
        alert('云数据库连接失败,将使用本地存储');
    }
}

// 数据存储
let incomeRecords = [];
let savings = 0;
let expensePlans = [];
let savingsHistory = [];
let memos = [];
let customBg = null;

// 数据文件名(用于备份导出)
const BACKUP_FILENAME = 'finance_backup.json';

// 图表实例
let profitChart = null;

// 标题点击计数
let headerClickCount = 0;
let headerClickTimer = null;

// 清除数据密码
const CLEAR_PASSWORD = '717506';

// 批量导入ID计数器
let batchIdCounter = 0;

// 处理标题点击
async function handleHeaderClick() {
    headerClickCount++;

    // 重置计数器（3秒内没有点击则重置）
    if (headerClickTimer) {
        clearTimeout(headerClickTimer);
    }

    headerClickTimer = setTimeout(() => {
        headerClickCount = 0;
    }, 3000);

    // 点击10次后弹出密码输入框
    if (headerClickCount === 10) {
        const password = prompt('请输入清除数据密码：');
        if (password === CLEAR_PASSWORD) {
            await clearAllData();
        } else if (password !== null) {
            alert('密码错误！');
        }
        headerClickCount = 0;
    }
}

// 清除所有数据
async function clearAllData() {
    if (confirm('确定要清除所有数据吗？此操作不可恢复！')) {
        // 从 Supabase 删除所有数据（先操作数据库）
        if (supabaseClient) {
            try {
                await supabaseClient.from('income_records').delete().neq('id', 'impossible-id');
                await supabaseClient.from('expense_plans').delete().neq('id', 'impossible-id');
                await supabaseClient.from('savings_history').delete().neq('id', 'impossible-id');
                await supabaseClient.from('memos').delete().neq('id', 'impossible-id');
                await supabaseClient.from('user_settings').update({
                    savings: 0,
                    background_image: null,
                    has_custom_bg: false,
                    updated_at: new Date().toISOString()
                }).eq('user_id', 'default');
            } catch (error) {
                console.error('清除 Supabase 数据失败:', error);
            }
        }

        // 清除所有本地数据（数据库操作完成后）
        incomeRecords = [];
        savings = 0;
        expensePlans = [];
        savingsHistory = [];
        memos = [];
        customBg = null;

        // 还原默认背景
        document.body.style.background = 'linear-gradient(135deg, #ff8fd8 0%, #5ab5ff 50%, #64f0c4 100%)';

        document.body.classList.remove('has-custom-bg');

        // 刷新界面
        updateDashboard();
        renderIncomeList();
        renderPlanList();
        renderSavingsList();

        // 提示
        alert('所有数据已清除！');
    }
}

// 初始化
async function init() {
    // 初始化 Supabase 客户端
    initSupabase();

    // 从 Supabase 加载数据
    await loadFromSupabase();

    setupTabNavigation();
    updateDashboard();
    renderIncomeList();
    renderPlanList();
    renderSavingsList();

    // 加载背景
    if (customBg) {
        document.body.style.background = `url(${customBg}) center/cover no-repeat fixed`;
        document.body.classList.add('has-custom-bg');
    }

    // 设置默认日期为今天
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('incomeDate').value = today;
    document.getElementById('planDate').value = today;
    document.getElementById('planExpectedDate').value = today;

    // 初始化存款输入框
    addSavingsInput();

    // 每分钟更新倒计时
    setInterval(updateCountdowns, 60000);
}

// 从 Supabase 加载数据
async function loadFromSupabase() {
    if (!supabaseClient) {
        alert('云数据库未连接，请检查配置');
        return;
    }

    try {
        // 加载所有数据
        const [incomeResult, plansResult, historyResult, memosResult, settingsResult] = await Promise.all([
            supabaseClient.from('income_records').select('*').order('date', { ascending: false }),
            supabaseClient.from('expense_plans').select('*').order('date', { ascending: false }),
            supabaseClient.from('savings_history').select('*').order('date', { ascending: false }),
            supabaseClient.from('memos').select('*').order('updated_at', { ascending: false }),
            supabaseClient.from('user_settings').select('*').eq('user_id', 'default').maybeSingle()
        ]);

        // 加载收入记录
        if (incomeResult.data) {
            incomeRecords = incomeResult.data.map(r => ({
                id: r.id,
                date: r.date,
                name: r.name,
                amount: parseFloat(r.amount),
                originalAmount: r.original_amount ? parseFloat(r.original_amount) : parseFloat(r.amount),
                currency: r.currency || 'RMB'
            }));
        }

        // 加载花销规划
        if (plansResult.data) {
            expensePlans = plansResult.data.map(p => ({
                id: p.id,
                date: p.date,
                name: p.name,
                amount: parseFloat(p.amount),
                originalAmount: p.original_amount ? parseFloat(p.original_amount) : parseFloat(p.amount),
                currency: p.currency || 'RMB',
                expectedDate: p.expected_date,
                completed: p.completed,
                completedDate: p.completed_date
            }));
        }

        // 加载存款历史
        if (historyResult.data) {
            savingsHistory = historyResult.data.map(h => ({
                id: h.id,
                date: h.date,
                amount: parseFloat(h.amount),
                change: h.change ? parseFloat(h.change) : 0,
                details: h.details
            }));
        }

        // 加载备忘录
        if (memosResult.data) {
            memos = memosResult.data.map(m => ({
                id: m.id,
                content: m.content,
                tags: m.tags || [],
                createdAt: m.created_at,
                updatedAt: m.updated_at
            }));
        }

        // 加载用户设置(存款和背景)
        if (settingsResult.data) {
            savings = parseFloat(settingsResult.data.savings) || 0;
            if (settingsResult.data.background_image && settingsResult.data.has_custom_bg) {
                customBg = settingsResult.data.background_image;
            }
        }

        console.log('从 Supabase 加载数据成功');
    } catch (error) {
        console.error('从 Supabase 加载失败:', error);
        alert('加载数据失败，请检查网络连接');
    }
}

// 保存到 Supabase
async function saveToSupabase() {
    if (!supabaseClient) {
        alert('云数据库未连接，数据未保存');
        return;
    }

    try {
        // 保存或更新用户设置(存款和背景)
        const { error: settingsError } = await supabaseClient
            .from('user_settings')
            .upsert({
                user_id: 'default',
                savings: savings,
                background_image: customBg,
                has_custom_bg: customBg !== null,
                updated_at: new Date().toISOString()
            }, {
                onConflict: 'user_id'
            });

        if (settingsError) {
            console.error('保存用户设置失败:', settingsError);
        }

        console.log('保存到 Supabase 成功');
    } catch (error) {
        console.error('保存到 Supabase 失败:', error);
        alert('保存数据失败，请检查网络连接');
    }
}

// 保存数据到JSON文件(触发下载) - 用于备份
function saveDataToFile() {
    const data = {
        incomeRecords,
        savings,
        expensePlans,
        savingsHistory,
        memos,
        updateTime: new Date().toISOString()
    };

    const content = JSON.stringify(data, null, 2);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);

    link.setAttribute('href', url);
    link.setAttribute('download', BACKUP_FILENAME);
    link.style.visibility = 'hidden';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// 导入数据
async function importData() {
    document.getElementById('dataImport').click();
}

// 处理数据导入
async function handleDataImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    // 检查文件类型
    if (!file.name.endsWith('.json')) {
        alert('请选择 JSON 格式的备份文件');
        return;
    }

    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = JSON.parse(e.target.result);

            // 验证数据格式
            if (!data.incomeRecords && !data.savings && !data.expensePlans && !data.savingsHistory && !data.memos) {
                alert('备份文件格式不正确！');
                return;
            }

            // 确认导入
            if (!confirm('导入数据将覆盖当前数据，确定要继续吗？')) {
                document.getElementById('dataImport').value = '';
                return;
            }

            // 先删除 Supabase 中的所有数据
            if (supabaseClient) {
                try {
                    await supabaseClient.from('income_records').delete().neq('id', 'impossible-id');
                    await supabaseClient.from('expense_plans').delete().neq('id', 'impossible-id');
                    await supabaseClient.from('savings_history').delete().neq('id', 'impossible-id');
                    await supabaseClient.from('memos').delete().neq('id', 'impossible-id');
                } catch (error) {
                    console.error('清除 Supabase 旧数据失败:', error);
                }
            }

            // 导入数据到本地变量
            if (data.incomeRecords) incomeRecords = data.incomeRecords;
            if (data.savings !== undefined) savings = data.savings;
            if (data.expensePlans) expensePlans = data.expensePlans;
            if (data.savingsHistory) savingsHistory = data.savingsHistory;
            if (data.memos) memos = data.memos;

            // 批量插入数据到 Supabase
            if (supabaseClient) {
                try {
                    // 批量插入收入记录
                    if (data.incomeRecords && data.incomeRecords.length > 0) {
                        await supabaseClient
                            .from('income_records')
                            .insert(data.incomeRecords.map(r => ({
                                id: r.id,
                                date: r.date,
                                name: r.name,
                                amount: r.amount,
                                original_amount: r.originalAmount || r.amount,
                                currency: r.currency || 'RMB',
                                user_id: 'default'
                            })));
                    }

                    // 批量插入花销规划
                    if (data.expensePlans && data.expensePlans.length > 0) {
                        await supabaseClient
                            .from('expense_plans')
                            .insert(data.expensePlans.map(p => ({
                                id: p.id,
                                date: p.date,
                                name: p.name,
                                amount: p.amount,
                                original_amount: p.originalAmount || p.amount,
                                currency: p.currency || 'RMB',
                                expected_date: p.expectedDate,
                                completed: p.completed || false,
                                completed_date: p.completedDate || null,
                                user_id: 'default'
                            })));
                    }

                    // 批量插入存款历史
                    if (data.savingsHistory && data.savingsHistory.length > 0) {
                        await supabaseClient
                            .from('savings_history')
                            .insert(data.savingsHistory.map(h => ({
                                id: h.id,
                                date: h.date,
                                amount: h.amount,
                                change: h.change || 0,
                                details: h.details || [],
                                user_id: 'default'
                            })));
                    }

                    // 批量插入备忘录
                    if (data.memos && data.memos.length > 0) {
                        await supabaseClient
                            .from('memos')
                            .insert(data.memos.map(m => ({
                                id: m.id,
                                content: m.content,
                                tags: m.tags || [],
                                user_id: 'default'
                            })));
                    }

                    // 更新用户设置
                    await saveToSupabase();

                } catch (error) {
                    console.error('导入数据到 Supabase 失败:', error);
                    alert('导入到云端失败，但本地数据已加载');
                }
            }

            // 刷新界面
            updateDashboard();
            renderIncomeList();
            renderPlanList();
            renderSavingsList();

            // 清空文件输入
            document.getElementById('dataImport').value = '';

            alert('数据导入成功！');
        } catch (error) {
            console.error('导入失败:', error);
            alert('导入失败，请检查文件格式是否正确！');
        }
    };
    reader.readAsText(file);
}

// 标签页导航
function setupTabNavigation() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;

            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            const targetContent = document.getElementById(tabId);
            if (targetContent) {
                targetContent.classList.add('active');
            }

            // 切换到仪表板时刷新图表
            if (tabId === 'dashboard') {
                updateDashboard();
            }
        });
    });
}

// ============ 仪表板 ============

function updateDashboard() {
    // 1. 项目收入总和
    const totalIncome = incomeRecords.reduce((sum, record) => sum + record.amount, 0);
    document.getElementById('totalIncome').textContent = `¥${totalIncome.toFixed(2)}`;

    // 2. 当前存款
    document.getElementById('currentSavings').textContent = `¥${savings.toFixed(2)}`;

    // 3. 预计存款（当前存款 + 花销规划的收支，未完成的才参与计算）
    const planTotal = expensePlans
        .filter(plan => !plan.completed)
        .reduce((sum, record) => sum + record.amount, 0);
    const projectedSavings = savings + planTotal;
    document.getElementById('projectedSavings').textContent = `¥${projectedSavings.toFixed(2)}`;

    // 4 & 5. 倒计时
    updateCountdowns();

    // 6. 绘制图表
    renderChart();
}

function updateCountdowns() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 筛选有预期日期且未完成的记录
    const plansWithDates = expensePlans
        .filter(plan => !plan.completed && plan.expectedDate)
        .map(plan => ({
            ...plan,
            expectedDateObj: new Date(plan.expectedDate)
        }))
        .sort((a, b) => a.expectedDateObj - b.expectedDateObj);

    // 4. 最近花销倒计时
    const nextExpense = plansWithDates.find(plan => plan.expectedDateObj >= today);
    const nextCountdownEl = document.getElementById('nextExpenseCountdown');
    if (nextExpense) {
        const days = Math.ceil((nextExpense.expectedDateObj - today) / (1000 * 60 * 60 * 24));
        nextCountdownEl.textContent = `${days}天`;
    } else {
        nextCountdownEl.textContent = '无';
    }

    // 5. 最晚花销倒计时
    const lastExpense = plansWithDates[plansWithDates.length - 1];
    const lastCountdownEl = document.getElementById('lastExpenseCountdown');
    if (lastExpense && lastExpense.expectedDateObj >= today) {
        const days = Math.ceil((lastExpense.expectedDateObj - today) / (1000 * 60 * 60 * 24));
        lastCountdownEl.textContent = `${days}天`;
    } else {
        lastCountdownEl.textContent = '无';
    }
}

// 绘制图表
function renderChart() {
    const canvas = document.getElementById('profitChart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    // 只使用项目收入数据(按时间排序)
    const allRecords = [...incomeRecords].sort((a, b) => new Date(a.date) - new Date(b.date));

    // 清空画布
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (allRecords.length === 0) {
        ctx.font = '16px Microsoft YaHei';
        ctx.fillStyle = '#1c8fe0';

        ctx.textAlign = 'center';
        ctx.fillText('暂无数据', canvas.width / 2, canvas.height / 2);
        return;
    }

    // 设置画布大小
    canvas.width = canvas.offsetWidth;
    canvas.height = 400;

    // 移动端适配 - 检测屏幕宽度
    const isMobile = window.innerWidth <= 768;
    const isSmallMobile = window.innerWidth <= 480;

    // 根据屏幕大小调整边距
    const padding = isSmallMobile ? 40 : (isMobile ? 50 : 60);

    const chartWidth = canvas.width - padding * 2;
    const chartHeight = canvas.height - padding * 2;

    // 计算累计金额
    let cumulative = 0;
    const dataPoints = allRecords.map(record => {
        cumulative += record.amount;
        return {
            date: new Date(record.date),
            amount: cumulative,
            label: record.name
        };
    });

    // 找出最大最小值
    const maxAmount = Math.max(...dataPoints.map(d => d.amount), 100);
    const minAmount = Math.min(...dataPoints.map(d => d.amount), 0);
    const amountRange = maxAmount - minAmount;

    // 绘制坐标轴
    ctx.strokeStyle = '#8fd8ff';

    ctx.lineWidth = 1;

    // Y轴
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, canvas.height - padding);
    ctx.stroke();

    // X轴
    ctx.beginPath();
    ctx.moveTo(padding, canvas.height - padding);
    ctx.lineTo(canvas.width - padding, canvas.height - padding);
    ctx.stroke();

    // 绘制Y轴刻度 - 移动端减少刻度数量
    ctx.fillStyle = '#1ac6b5';

    const yFontSize = isSmallMobile ? 10 : (isMobile ? 11 : 12);
    ctx.font = `${yFontSize}px Arial`;
    ctx.textAlign = 'right';

    const ySteps = isMobile ? 3 : 5; // 移动端只显示3个刻度
    for (let i = 0; i <= ySteps; i++) {
        const value = minAmount + (amountRange * i / ySteps);
        const y = canvas.height - padding - (chartHeight * i / ySteps);

        // 移动端简化显示
        if (isSmallMobile && value >= 1000) {
            ctx.fillText((value / 1000).toFixed(1) + 'k', padding - 8, y + 3);
        } else {
            ctx.fillText(value.toFixed(0), padding - (isSmallMobile ? 8 : 10), y + (isSmallMobile ? 3 : 4));
        }

        // 绘制水平网格线
        ctx.strokeStyle = '#f0f0f0';
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(canvas.width - padding, y);
        ctx.stroke();
    }

    // 计算数据点的坐标
    const points = dataPoints.map((point, index) => ({
        x: padding + (dataPoints.length > 1 ? chartWidth * index / (dataPoints.length - 1) : chartWidth / 2),
        y: canvas.height - padding - ((point.amount - minAmount) / amountRange * chartHeight),
        ...point
    }));

    // 绘制平滑曲线(贝塞尔曲线)
    if (points.length > 1) {
        ctx.strokeStyle = '#4da3ff';
        ctx.lineWidth = 3;

        ctx.beginPath();

        ctx.moveTo(points[0].x, points[0].y);

        for (let i = 0; i < points.length - 1; i++) {
            const xc = (points[i].x + points[i + 1].x) / 2;
            const yc = (points[i].y + points[i + 1].y) / 2;
            ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
        }

        ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
        ctx.stroke();
    }

    // 绘制渐变填充
    if (points.length > 0) {
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);

        for (let i = 0; i < points.length - 1; i++) {
            const xc = (points[i].x + points[i + 1].x) / 2;
            const yc = (points[i].y + points[i + 1].y) / 2;
            ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
        }

        ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
        ctx.lineTo(points[points.length - 1].x, canvas.height - padding);
        ctx.lineTo(points[0].x, canvas.height - padding);
        ctx.closePath();

        const gradient = ctx.createLinearGradient(0, padding, 0, canvas.height - padding);
        gradient.addColorStop(0, 'rgba(102, 126, 234, 0.3)');
        gradient.addColorStop(1, 'rgba(102, 126, 234, 0.05)');
        ctx.fillStyle = gradient;
        ctx.fill();
    }

    // 只在数据点少于等于10个时显示全部数据点,否则只显示关键点
    const showAllPoints = dataPoints.length <= 10;
    const maxPoints = isMobile ? 6 : 10; // 移动端最多显示6个点
    const pointInterval = Math.ceil(dataPoints.length / maxPoints);

    points.forEach((point, index) => {
        // 只在需要时绘制点
        if (showAllPoints || index === 0 || index === points.length - 1 || index % pointInterval === 0) {
            // 绘制点 - 移动端点更小
            const pointRadius = isSmallMobile ? 2.5 : (isMobile ? 3 : 4);
            ctx.beginPath();
            ctx.arc(point.x, point.y, pointRadius, 0, Math.PI * 2);
            ctx.fillStyle = '#4da3ff';
            ctx.fill();
            ctx.strokeStyle = 'white';

            ctx.lineWidth = isMobile ? 1.5 : 2;
            ctx.stroke();

            // 绘制金额标签(只在关键点显示) - 移动端简化或隐藏
            if (!isSmallMobile && (index === 0 || index === points.length - 1 || index % pointInterval === 0)) {
                ctx.fillStyle = '#4da3ff';
                const labelFontSize = isMobile ? 9 : 11;

                ctx.font = `bold ${labelFontSize}px Arial`;
                ctx.textAlign = 'center';

                // 简化金额显示
                let amountText = `¥${point.amount.toFixed(0)}`;
                if (isMobile && point.amount >= 1000) {
                    amountText = `¥${(point.amount / 1000).toFixed(1)}k`;
                }

                ctx.fillText(amountText, point.x, point.y - (isMobile ? 8 : 12));
            }
        }
    });

    // 绘制日期区间标签(横轴) - 移动端简化
    ctx.fillStyle = '#1c8fe0';

    const xFontSize = isSmallMobile ? 9 : (isMobile ? 10 : 12);
    ctx.font = `${xFontSize}px Arial`;
    ctx.textAlign = 'center';

    // 起始日期
    const startDate = points[0].date;
    const startDateStr = `${startDate.getMonth() + 1}/${startDate.getDate()}`;
    ctx.fillText(startDateStr, padding, canvas.height - padding + (isSmallMobile ? 15 : 20));

    // 结束日期
    const endDate = points[points.length - 1].date;
    const endDateStr = `${endDate.getMonth() + 1}/${endDate.getDate()}`;
    ctx.fillText(endDateStr, canvas.width - padding, canvas.height - padding + (isSmallMobile ? 15 : 20));

    // 中间显示日期区间提示 - 移动端简化
    const months = (endDate.getFullYear() - startDate.getFullYear()) * 12 + (endDate.getMonth() - startDate.getMonth());
    const days = Math.floor((endDate - startDate) / (1000 * 60 * 60 * 24));
    let timeRangeText = '';
    if (days > 365) {
        timeRangeText = `${(months / 12).toFixed(1)}年`;
    } else if (days > 30) {
        timeRangeText = `${(days / 30).toFixed(0)}个月`;
    } else {
        timeRangeText = `${days}天`;
    }

    // 移动端只显示记录数或简短信息
    if (isSmallMobile) {
        ctx.fillText(`${dataPoints.length}条`, (padding + canvas.width - padding) / 2, canvas.height - padding + 15);
    } else if (isMobile) {
        ctx.fillText(`${dataPoints.length}条·${timeRangeText}`, (padding + canvas.width - padding) / 2, canvas.height - padding + 20);
    } else {
        ctx.fillText(`共 ${dataPoints.length} 条记录 · ${timeRangeText}`, (padding + canvas.width - padding) / 2, canvas.height - padding + 20);
    }
}

// ============ 项目收入 ============

async function saveIncome() {
    const id = document.getElementById('incomeId').value;
    const date = document.getElementById('incomeDate').value;
    const name = document.getElementById('incomeName').value.trim();
    const amount = parseFloat(document.getElementById('incomeAmount').value);
    const currency = document.getElementById('incomeCurrency').value;

    if (!date || !name || isNaN(amount)) {
        alert('请填写完整信息');
        return;
    }

    // 汇率转换（1 USD = 7 RMB）
    const exchangeRate = 7;
    const convertedAmount = currency === 'USD' ? amount * exchangeRate : amount;

    if (id) {
        // 编辑 - 更新本地和 Supabase
        const index = incomeRecords.findIndex(r => r.id === id);
        if (index !== -1) {
            incomeRecords[index] = {
                id,
                date,
                name,
                amount: convertedAmount,
                originalAmount: amount,
                currency
            };

            // 同步到 Supabase
            if (supabaseClient) {
                try {
                    await supabaseClient
                        .from('income_records')
                        .update({
                            date,
                            name,
                            amount: convertedAmount,
                            original_amount: amount,
                            currency,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', id);
                } catch (error) {
                    console.error('更新收入记录到 Supabase 失败:', error);
                }
            }
        }
    } else {
        // 新增 - 添加到本地和 Supabase
        const newId = Date.now().toString();
        const newRecord = {
            id: newId,
            date,
            name,
            amount: convertedAmount,
            originalAmount: amount,
            currency
        };
        incomeRecords.push(newRecord);

        // 同步到 Supabase
            if (supabaseClient) {
                try {
                    await supabaseClient
                        .from('income_records')
                        .insert({
                            id: newId,
                            date,
                            name,
                            amount: convertedAmount,
                            original_amount: amount,
                            currency,
                            user_id: 'default'
                        });
                } catch (error) {
                    console.error('添加收入记录到 Supabase 失败:', error);
                }
            }
    }

    await saveToSupabase();
    renderIncomeList();
    updateDashboard();
    clearIncomeForm();
    alert(id ? '修改成功！' : '添加成功！');
}

function editIncome(id) {
    const record = incomeRecords.find(r => r.id === id);
    if (!record) return;

    document.getElementById('incomeId').value = record.id;
    document.getElementById('incomeDate').value = record.date;
    document.getElementById('incomeName').value = record.name;
    document.getElementById('incomeAmount').value = record.originalAmount || record.amount;
    document.getElementById('incomeCurrency').value = record.currency || 'RMB';
}

async function deleteIncome(id) {
    if (!confirm('确定要删除这条记录吗？')) return;

    incomeRecords = incomeRecords.filter(r => r.id !== id);

    // 从 Supabase 删除
    if (supabaseClient) {
        try {
            await supabaseClient.from('income_records').delete().eq('id', id);
        } catch (error) {
            console.error('从 Supabase 删除收入记录失败:', error);
        }
    }

    await saveToSupabase();
    renderIncomeList();
    updateDashboard();
}

function clearIncomeForm() {
    document.getElementById('incomeId').value = '';
    document.getElementById('incomeName').value = '';
    document.getElementById('incomeAmount').value = '';
    document.getElementById('incomeCurrency').value = 'RMB';
    document.getElementById('incomeDate').value = new Date().toISOString().split('T')[0];
}

function renderIncomeList() {
    const tbody = document.getElementById('incomeList');
    tbody.innerHTML = '';

    if (incomeRecords.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#1c8fe0; padding:20px;">暂无数据</td></tr>';

        return;
    }

    // 按日期降序排序（从近到远）
    const sorted = [...incomeRecords].sort((a, b) => new Date(b.date) - new Date(a.date));

    sorted.forEach(record => {
        const currency = record.currency || 'RMB';
        const originalAmount = record.originalAmount !== undefined ? record.originalAmount : record.amount;
        const convertedAmount = record.amount;

        let amountDisplay;
        if (currency === 'USD') {
            amountDisplay = `<span style="color:#1c8fe0; font-size:12px;">$${originalAmount.toFixed(2)}</span> <span style="color:#42d697; font-weight:bold;">¥${convertedAmount.toFixed(2)}</span>`;

        } else {
            amountDisplay = `<span class="amount-positive">¥${convertedAmount.toFixed(2)}</span>`;
        }

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${record.date}</td>
            <td>${record.name}</td>
            <td>${amountDisplay}</td>
            <td>
                <button class="btn btn-small btn-primary" onclick="editIncome('${record.id}')">编辑</button>
                <button class="btn btn-small btn-danger" onclick="deleteIncome('${record.id}')">删除</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

// 展开/收起项目收入批量导入表单
function toggleIncomeBatch() {
    const form = document.getElementById('incomeBatchForm');
    if (form.style.display === 'none') {
        form.style.display = 'block';
    } else {
        form.style.display = 'none';
    }
}

// 批量导入项目收入
async function importIncomeBatch() {
    const batchData = document.getElementById('incomeBatchData').value.trim();
    const currency = document.getElementById('incomeCurrency').value;

    if (!batchData) {
        alert('请输入要导入的数据');
        return;
    }

    const lines = batchData.split('\n').filter(line => line.trim());
    let successCount = 0;
    let errorCount = 0;
    const exchangeRate = 7;
    const baseTimestamp = Date.now();

    // 先收集所有要导入的记录
    const newRecords = [];

    lines.forEach((line, index) => {
        const parts = line.split(',').map(p => p.trim());
        if (parts.length >= 3) {
            const date = parts[0];
            const name = parts[1];
            const amount = parseFloat(parts[2]);

            if (date && name && !isNaN(amount)) {
                const convertedAmount = currency === 'USD' ? amount * exchangeRate : amount;
                newRecords.push({
                    id: `${baseTimestamp}_${index}_${Math.random().toString(36).substring(2, 11)}`,
                    date,
                    name,
                    amount: convertedAmount,
                    originalAmount: amount,
                    currency
                });
                successCount++;
            } else {
                errorCount++;
            }
        } else {
            errorCount++;
        }
    });

    // 批量添加到主数组
    incomeRecords.push(...newRecords);

    // 同步到 Supabase
    if (supabaseClient && newRecords.length > 0) {
        try {
            await supabaseClient
                .from('income_records')
                .insert(newRecords.map(r => ({
                    id: r.id,
                    date: r.date,
                    name: r.name,
                    amount: r.amount,
                    original_amount: r.originalAmount,
                    currency: r.currency,
                    user_id: 'default'
                })));
        } catch (error) {
            console.error('批量导入到 Supabase 失败:', error);
        }
    }

    await saveToSupabase();
    renderIncomeList();
    updateDashboard();
    document.getElementById('incomeBatchData').value = '';
    document.getElementById('incomeBatchForm').style.display = 'none';

    if (errorCount > 0) {
        alert(`导入完成！成功导入 ${successCount} 条，失败 ${errorCount} 条`);
    } else {
        alert(`成功导入 ${successCount} 条记录！`);
    }
}

// ============ 存款管理 ============

// 添加多币种输入框
function addSavingsInput() {
    const container = document.getElementById('savingsInputsContainer');

    const inputGroup = document.createElement('div');
    inputGroup.className = 'savings-input-group';
    inputGroup.innerHTML = `
        <input type="number" class="savings-amount-input" placeholder="金额" step="0.01">
        <select class="savings-currency-select">
            <option value="RMB">RMB</option>
            <option value="USD">USD</option>
        </select>
        <button class="btn btn-small btn-danger" onclick="removeSavingsInput(this)">删除</button>
    `;

    container.appendChild(inputGroup);
}

// 删除多币种输入框
function removeSavingsInput(btn) {
    const container = document.getElementById('savingsInputsContainer');
    if (container.children.length > 1) {
        btn.parentElement.remove();
    } else {
        alert('至少保留一个输入框');
    }
}

async function saveSavings() {
    const container = document.getElementById('savingsInputsContainer');
    const inputGroups = container.querySelectorAll('.savings-input-group');

    let totalRMB = 0;
    const exchangeRate = 7;
    const details = [];

    // 收集所有输入框的金额
    inputGroups.forEach(group => {
        const amount = parseFloat(group.querySelector('.savings-amount-input').value);
        const currency = group.querySelector('.savings-currency-select').value;

        if (!isNaN(amount) && amount !== 0) {
            const converted = currency === 'USD' ? amount * exchangeRate : amount;
            totalRMB += converted;

            details.push({
                originalAmount: amount,
                currency,
                convertedAmount: converted
            });
        }
    });

    if (totalRMB === 0) {
        alert('请输入至少一个有效金额');
        return;
    }

    const oldAmount = savings;
    savings = totalRMB;

    // 添加到历史记录
    const newHistoryRecord = {
        id: Date.now().toString(),
        date: new Date().toISOString(),
        amount: savings,
        change: savings - oldAmount,
        details
    };
    savingsHistory.push(newHistoryRecord);

    // 只保留最近300条记录
    if (savingsHistory.length > 300) {
        savingsHistory = savingsHistory.slice(-300);
    }

    // 同步历史记录到 Supabase
    if (supabaseClient) {
        try {
            await supabaseClient.from('savings_history').insert({
                id: newHistoryRecord.id,
                date: newHistoryRecord.date,
                amount: savings,
                change: savings - oldAmount,
                details: details,
                user_id: 'default'
            });
        } catch (error) {
            console.error('添加存款历史到 Supabase 失败:', error);
        }
    }

    // 重置输入框，保留一个空输入框
    container.innerHTML = '';
    addSavingsInput();

    await saveToSupabase();
    updateDashboard();
    renderSavingsList();
    alert('保存成功！');
}

function renderSavingsList() {
    const tbody = document.getElementById('savingsList');
    tbody.innerHTML = '';

    if (savingsHistory.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:#1c8fe0; padding:20px;">暂无历史记录</td></tr>';

        return;
    }

    // 按日期降序排序（从近到远）
    const sorted = [...savingsHistory].sort((a, b) => new Date(b.date) - new Date(a.date));

    sorted.forEach(record => {
        const date = new Date(record.date);
        const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

        // 显示总金额
        const amountDisplay = `<span class="amount-positive">¥${record.amount.toFixed(2)}</span>`;

        // 显示变动
        let changeHtml = '';
        if (record.change > 0) {
            changeHtml = `<span class="amount-positive">+¥${record.change.toFixed(2)}</span>`;
        } else if (record.change < 0) {
            changeHtml = `<span class="amount-negative">¥${record.change.toFixed(2)}</span>`;
        } else {
            changeHtml = `<span style="color: #1c8fe0;">¥0.00</span>`;

        }

        // 显示明细（如果有）
        let detailsHtml = '';
        if (record.details && record.details.length > 0) {
            const detailParts = record.details.map(d => {
                const currencySymbol = d.currency === 'USD' ? '$' : '¥';
                return `${currencySymbol}${d.originalAmount.toFixed(2)}`;
            }).join(' + ');
            detailsHtml = `<div style="font-size: 11px; color: #1ac6b5; margin-top: 4px;">${detailParts}</div>`;

        } else {
            // 兼容旧数据格式
            const currency = record.currency || 'RMB';
            const originalAmount = record.originalAmount !== undefined ? record.originalAmount : record.amount;
            const currencySymbol = currency === 'USD' ? '$' : '¥';
            if (currency === 'USD') {
                detailsHtml = `<div style="font-size: 11px; color: #1ac6b5; margin-top: 4px;">${currencySymbol}${originalAmount.toFixed(2)}</div>`;

            }
        }

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${dateStr}</td>
            <td>
                ${amountDisplay}
                ${detailsHtml}
            </td>
            <td>${changeHtml}</td>
        `;
        tbody.appendChild(row);
    });
}

// ============ 花销规划 ============

async function savePlan() {
    const id = document.getElementById('planId').value;
    const date = document.getElementById('planDate').value;
    const name = document.getElementById('planName').value.trim();
    const amount = parseFloat(document.getElementById('planAmount').value);
    let expectedDate = document.getElementById('planExpectedDate').value;
    const currency = document.getElementById('planCurrency').value;

    if (!date || !name || isNaN(amount)) {
        alert('请填写完整信息');
        return;
    }

    // 如果没有预期时间,默认使用项目记录时间
    if (!expectedDate) {
        expectedDate = date;
    }

    // 汇率转换(1 USD = 7 RMB)
    const exchangeRate = 7;
    const convertedAmount = currency === 'USD' ? amount * exchangeRate : amount;

    if (id) {
        // 编辑,保留原有的 completed 状态
        const index = expensePlans.findIndex(r => r.id === id);
        if (index !== -1) {
            const existingRecord = expensePlans[index];
            expensePlans[index] = {
                id,
                date,
                name,
                amount: convertedAmount,
                originalAmount: amount,
                currency,
                expectedDate,
                completed: existingRecord.completed || false,
                completedDate: existingRecord.completedDate || null
            };

            // 同步到 Supabase
            if (supabaseClient) {
                try {
                    await supabaseClient
                        .from('expense_plans')
                        .update({
                            date,
                            name,
                            amount: convertedAmount,
                            original_amount: amount,
                            currency,
                            expected_date: expectedDate,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', id);
                } catch (error) {
                    console.error('更新花销规划到 Supabase 失败:', error);
                }
            }
        }
    } else {
        // 新增
        const newId = Date.now().toString();
        const newRecord = {
            id: newId,
            date,
            name,
            amount: convertedAmount,
            originalAmount: amount,
            currency,
            expectedDate,
            completed: false,
            completedDate: null
        };
        expensePlans.push(newRecord);

        // 同步到 Supabase
        if (supabaseClient) {
            try {
                await supabaseClient
                    .from('expense_plans')
                    .insert({
                        id: newId,
                        date,
                        name,
                        amount: convertedAmount,
                        original_amount: amount,
                        currency,
                        expected_date: expectedDate,
                        completed: false,
                        user_id: 'default'
                    });
            } catch (error) {
                console.error('添加花销规划到 Supabase 失败:', error);
            }
        }
    }

    await saveToSupabase();
    renderPlanList();
    updateDashboard();
    clearPlanForm();
    alert(id ? '修改成功！' : '添加成功！');
}

function editPlan(id) {
    const record = expensePlans.find(r => r.id === id);
    if (!record) return;

    document.getElementById('planId').value = record.id;
    document.getElementById('planDate').value = record.date;
    document.getElementById('planName').value = record.name;
    document.getElementById('planAmount').value = record.originalAmount || record.amount;
    document.getElementById('planCurrency').value = record.currency || 'RMB';
    document.getElementById('planExpectedDate').value = record.expectedDate || '';
}

async function deletePlan(id) {
    if (!confirm('确定要删除这条记录吗？')) return;

    expensePlans = expensePlans.filter(r => r.id !== id);

    // 从 Supabase 删除
    if (supabaseClient) {
        try {
            await supabaseClient.from('expense_plans').delete().eq('id', id);
        } catch (error) {
            console.error('从 Supabase 删除花销规划失败:', error);
        }
    }

    await saveToSupabase();
    renderPlanList();
    updateDashboard();
}

// 切换花销规划完成状态
async function togglePlanComplete(id) {
    const record = expensePlans.find(r => r.id === id);
    if (!record) return;

    const today = new Date().toISOString().split('T')[0];

    if (record.completed) {
        // 取消完成状态
        record.completed = false;
        record.completedDate = null;
    } else {
        // 标记为完成
        record.completed = true;
        record.completedDate = today;
    }

    // 同步到 Supabase
    if (supabaseClient) {
        try {
            await supabaseClient
                .from('expense_plans')
                .update({
                    completed: record.completed,
                    completed_date: record.completedDate,
                    updated_at: new Date().toISOString()
                })
                .eq('id', id);
        } catch (error) {
            console.error('更新完成状态到 Supabase 失败:', error);
        }
    }

    await saveToSupabase();
    renderPlanList();
    updateDashboard();
}

function clearPlanForm() {
    document.getElementById('planId').value = '';
    document.getElementById('planName').value = '';
    document.getElementById('planAmount').value = '';
    document.getElementById('planCurrency').value = 'RMB';
    document.getElementById('planDate').value = new Date().toISOString().split('T')[0];
    document.getElementById('planExpectedDate').value = new Date().toISOString().split('T')[0];
}

function renderPlanList() {
    const tbody = document.getElementById('planList');
    tbody.innerHTML = '';

    if (expensePlans.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#1c8fe0; padding:20px;">暂无数据</td></tr>';

        return;
    }

    // 按日期降序排序（从近到远）
    const sorted = [...expensePlans].sort((a, b) => new Date(b.date) - new Date(a.date));

    sorted.forEach(record => {
        const amountClass = record.amount >= 0 ? 'amount-positive' : 'amount-negative';
        const sign = record.amount >= 0 ? '+' : '';

        // 显示币种信息
        const currency = record.currency || 'RMB';
        const originalAmount = record.originalAmount !== undefined ? record.originalAmount : record.amount;

        let amountDisplay;
        if (currency === 'USD') {
            const originalSign = originalAmount >= 0 ? '+' : '';
            amountDisplay = `<span class="${amountClass}">${sign}¥${record.amount.toFixed(2)}</span> <span style="color:#1c8fe0; font-size:12px;">${originalSign}$${Math.abs(originalAmount).toFixed(2)}</span>`;

        } else {
            amountDisplay = `<span class="${amountClass}">${sign}¥${record.amount.toFixed(2)}</span>`;
        }

        // 已完成状态样式
        const rowStyle = record.completed ? 'background-color: #f0f9f0; opacity: 0.7;' : '';
        const completedBtnClass = record.completed ? 'btn-secondary' : 'btn-success';
        const completedBtnText = record.completed ? '未完成' : '完成';
        const statusBadge = record.completed ? '<span style="background:#4CAF50; color:white; padding:3px 6px; border-radius:10px; font-size:12px; margin-right:5px; display:inline-block; white-space:nowrap; line-height:1;">已完成</span>' : '';

        const row = document.createElement('tr');
        row.style = rowStyle;
        row.innerHTML = `
            <td>${statusBadge}${record.date}</td>
            <td>${record.name}</td>
            <td>${amountDisplay}</td>
            <td>${record.completed ? record.completedDate : (record.expectedDate || '-')}</td>
            <td>
                <button class="btn btn-small ${completedBtnClass}" onclick="togglePlanComplete('${record.id}')" style="margin-right: 4px;">${completedBtnText}</button>
                <button class="btn btn-small btn-primary" onclick="editPlan('${record.id}')">编辑</button>
                <button class="btn btn-small btn-danger" onclick="deletePlan('${record.id}')">删除</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

// 展开/收起花销规划批量导入表单
function togglePlanBatch() {
    const form = document.getElementById('planBatchForm');
    if (form.style.display === 'none') {
        form.style.display = 'block';
    } else {
        form.style.display = 'none';
    }
}

// 批量导入花销规划
async function importPlanBatch() {
    const batchData = document.getElementById('planBatchData').value.trim();
    const currency = document.getElementById('planCurrency').value;

    if (!batchData) {
        alert('请输入要导入的数据');
        return;
    }

    const lines = batchData.split('\n').filter(line => line.trim());
    let successCount = 0;
    let errorCount = 0;
    const exchangeRate = 7;
    const baseTimestamp = Date.now();

    // 先收集所有要导入的记录
    const newRecords = [];

    lines.forEach((line, index) => {
        const parts = line.split(',').map(p => p.trim());
        if (parts.length >= 3) {
            const date = parts[0];
            const name = parts[1];
            const amount = parseFloat(parts[2]);
            let expectedDate = parts[3] || '';

            // 如果没有预期时间,默认使用项目记录时间
            if (!expectedDate) {
                expectedDate = date;
            }

            if (date && name && !isNaN(amount)) {
                const convertedAmount = currency === 'USD' ? amount * exchangeRate : amount;
                newRecords.push({
                    id: `${baseTimestamp}_${index}_${Math.random().toString(36).substring(2, 11)}`,
                    date,
                    name,
                    amount: convertedAmount,
                    originalAmount: amount,
                    currency,
                    expectedDate
                });
                successCount++;
            } else {
                errorCount++;
            }
        } else {
            errorCount++;
        }
    });

    // 批量添加到主数组
    expensePlans.push(...newRecords);

    // 同步到 Supabase
    if (supabaseClient && newRecords.length > 0) {
        try {
            await supabaseClient
                .from('expense_plans')
                .insert(newRecords.map(r => ({
                    id: r.id,
                    date: r.date,
                    name: r.name,
                    amount: r.amount,
                    original_amount: r.originalAmount,
                    currency: r.currency,
                    expected_date: r.expectedDate,
                    completed: false,
                    user_id: 'default'
                })));
        } catch (error) {
            console.error('批量导入到 Supabase 失败:', error);
        }
    }

    await saveToSupabase();
    renderPlanList();
    updateDashboard();
    document.getElementById('planBatchData').value = '';
    document.getElementById('planBatchForm').style.display = 'none';

    if (errorCount > 0) {
        alert(`导入完成！成功导入 ${successCount} 条，失败 ${errorCount} 条`);
    } else {
        alert(`成功导入 ${successCount} 条记录！`);
    }
}

// ============ 导出功能 ============

function exportData() {
    const now = new Date();
    const timestamp = now.toISOString().slice(0, 10);
    const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

    // 创建Excel格式的CSV内容
    let csvContent = '\ufeff'; // BOM for Excel UTF-8

    // 导出仪表板数据
    const totalIncome = incomeRecords.reduce((sum, record) => sum + record.amount, 0);
    const planTotal = expensePlans.reduce((sum, record) => sum + record.amount, 0);
    const projectedSavings = savings + planTotal;

    csvContent += '财务看板数据导出\n';
    csvContent += `导出时间,${now.toLocaleString()}\n\n`;

    csvContent += '【仪表板】\n';
    csvContent += '项目,金额\n';
    csvContent += `项目收入总和,¥${totalIncome.toFixed(2)}\n`;
    csvContent += `当前存款,¥${savings.toFixed(2)}\n`;
    csvContent += `预计存款,¥${projectedSavings.toFixed(2)}\n\n`;

    // 导出项目收入
    csvContent += '【项目收入】\n';
    csvContent += '日期,项目名称,原始金额,币种,折合人民币\n';
    incomeRecords.sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(record => {
        const currency = record.currency || 'RMB';
        const originalAmount = record.originalAmount !== undefined ? record.originalAmount : record.amount;
        const currencySymbol = currency === 'USD' ? '$' : '¥';
        csvContent += `${record.date},${record.name},${currencySymbol}${originalAmount.toFixed(2)},${currency},¥${record.amount.toFixed(2)}\n`;
    });
    csvContent += '\n';

    // 导出存款历史
    csvContent += '【存款历史】\n';
    csvContent += '更新时间,存款金额,变动,明细\n';
    savingsHistory.sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(record => {
        const date = new Date(record.date);
        const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
        const change = record.change >= 0 ? `+¥${record.change.toFixed(2)}` : `¥${record.change.toFixed(2)}`;

        let details = '';
        if (record.details && record.details.length > 0) {
            details = record.details.map(d => {
                const currencySymbol = d.currency === 'USD' ? '$' : '¥';
                return `${currencySymbol}${d.originalAmount.toFixed(2)}(${d.currency})`;
            }).join(' + ');
        } else if (record.currency) {
            const currency = record.currency || 'RMB';
            const originalAmount = record.originalAmount !== undefined ? record.originalAmount : record.amount;
            const currencySymbol = currency === 'USD' ? '$' : '¥';
            details = `${currencySymbol}${originalAmount.toFixed(2)}(${currency})`;
        }

        csvContent += `${dateStr},¥${record.amount.toFixed(2)},${change},"${details}"\n`;
    });
    csvContent += '\n';

    // 导出花销规划
    csvContent += '【花销规划】\n';
    csvContent += '日期,项目名称,原始金额,币种,折合人民币,预期时间\n';
    expensePlans.sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(record => {
        const currency = record.currency || 'RMB';
        const originalAmount = record.originalAmount !== undefined ? record.originalAmount : record.amount;
        const currencySymbol = currency === 'USD' ? '$' : '¥';
        csvContent += `${record.date},${record.name},${currencySymbol}${originalAmount.toFixed(2)},${currency},${record.amount >= 0 ? '+' : ''}¥${record.amount.toFixed(2)},${record.expectedDate || ''}\n`;
    });

    // 创建下载链接
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);

    link.setAttribute('href', url);
    link.setAttribute('download', `财务看板数据_${timestamp}_${timeStr}.csv`);
    link.style.visibility = 'hidden';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', init);

// 添加提示信息
window.addEventListener('load', function() {
    console.log('💡 数据存储说明:');
    console.log('- 数据自动保存到 Supabase 云数据库');
    console.log('- 点击"备份数据"按钮可导出数据备份文件');
    console.log('- 导出的备份文件可用于数据迁移和恢复');
//  console.log('');
});

// 窗口大小改变时重绘图表
window.addEventListener('resize', () => {
    if (document.getElementById('dashboard').classList.contains('active')) {
        renderChart();
    }
});

// ============ 备忘录功能 ============

// 打开备忘录弹窗
function openMemoModal() {
    document.getElementById('memoModal').style.display = 'block';
    renderMemoList('time');
}

// 关闭备忘录弹窗
function closeMemoModal() {
    document.getElementById('memoModal').style.display = 'none';
}

// 保存备忘录
async function saveMemo() {
    const id = document.getElementById('memoId').value;
    const content = document.getElementById('memoContent').value.trim();
    const tagsInput = document.getElementById('memoTags').value.trim();

    if (!content) {
        alert('请输入备忘录内容');
        return;
    }

    // 处理标签
    const tags = tagsInput ? tagsInput.split(',').map(t => t.trim()).filter(t => t) : [];

    if (id) {
        // 编辑
        const index = memos.findIndex(m => m.id === id);
        if (index !== -1) {
            memos[index] = {
                ...memos[index],
                content,
                tags,
                updatedAt: new Date().toISOString()
            };

            // 同步到 Supabase
            if (supabaseClient) {
                try {
                    await supabaseClient
                        .from('memos')
                        .update({
                            content,
                            tags,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', id);
                } catch (error) {
                    console.error('更新备忘录到 Supabase 失败:', error);
                }
            }
        }
    } else {
        // 新增
        const newId = Date.now().toString();
        const newMemo = {
            id: newId,
            content,
            tags,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        memos.push(newMemo);

        // 同步到 Supabase
        if (supabaseClient) {
            try {
                await supabaseClient
                    .from('memos')
                    .insert({
                        id: newId,
                        content,
                        tags,
                        user_id: 'default'
                    });
            } catch (error) {
                console.error('添加备忘录到 Supabase 失败:', error);
            }
        }
    }

    await saveToSupabase();
    renderMemoList('time');
    clearMemoForm();
    alert(id ? '修改成功！' : '添加成功！');
}

// 编辑备忘录
function editMemo(id) {
    const memo = memos.find(m => m.id === id);
    if (!memo) return;

    document.getElementById('memoId').value = memo.id;
    document.getElementById('memoContent').value = memo.content;
    document.getElementById('memoTags').value = memo.tags.join(', ');
}

// 删除备忘录
async function deleteMemo(id) {
    if (!confirm('确定要删除这条备忘录吗？')) return;

    memos = memos.filter(m => m.id !== id);

    // 从 Supabase 删除
    if (supabaseClient) {
        try {
            await supabaseClient.from('memos').delete().eq('id', id);
        } catch (error) {
            console.error('从 Supabase 删除备忘录失败:', error);
        }
    }

    await saveToSupabase();
    renderMemoList('time');
}

// 清空备忘录表单
function clearMemoForm() {
    document.getElementById('memoId').value = '';
    document.getElementById('memoContent').value = '';
    document.getElementById('memoTags').value = '';
}

// 渲染备忘录列表
function renderMemoList(sortMode) {
    const container = document.getElementById('memoList');
    container.innerHTML = '';

    if (memos.length === 0) {
        container.innerHTML = '<div style="text-align:center; color:#1c8fe0; padding:30px;">暂无备忘录</div>';

        return;
    }

    if (sortMode === 'time') {
        // 按时间排序（最新在前）
        const sorted = [...memos].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

        sorted.forEach(memo => {
            const item = createMemoItem(memo);
            container.appendChild(item);
        });
    } else if (sortMode === 'tag') {
        // 按标签分组
        const grouped = {};

        memos.forEach(memo => {
            if (memo.tags.length === 0) {
                if (!grouped['未分类']) {
                    grouped['未分类'] = [];
                }
                grouped['未分类'].push(memo);
            } else {
                memo.tags.forEach(tag => {
                    if (!grouped[tag]) {
                        grouped[tag] = [];
                    }
                    grouped[tag].push(memo);
                });
            }
        });

        // 按标签名排序
        const sortedTags = Object.keys(grouped).sort();

        sortedTags.forEach(tag => {
            // 创建标签分组标题
            const section = document.createElement('div');
            section.className = 'memo-section';

            const title = document.createElement('div');
            title.className = 'memo-section-title';
            title.textContent = `🏷️ ${tag} (${grouped[tag].length})`;
            section.appendChild(title);

            // 按时间排序（最新在前）
            const sortedItems = [...grouped[tag]].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

            sortedItems.forEach(memo => {
                const item = createMemoItem(memo);
                section.appendChild(item);
            });

            container.appendChild(section);
        });
    }
}

// 创建备忘录项
function createMemoItem(memo) {
    const item = document.createElement('div');
    item.className = 'memo-item';

    const date = new Date(memo.updatedAt);
    const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

    // 标签HTML
    const tagsHtml = memo.tags.map(tag => `<span class="memo-tag">${tag}</span>`).join('');

    item.innerHTML = `
        <div class="memo-content">${escapeHtml(memo.content)}</div>
        <div class="memo-tags">${tagsHtml}</div>
        <div class="memo-date">更新时间: ${dateStr}</div>
        <div class="memo-actions">
            <button class="btn btn-small btn-primary" onclick="editMemo('${memo.id}')">编辑</button>
            <button class="btn btn-small btn-danger" onclick="deleteMemo('${memo.id}')">删除</button>
        </div>
    `;

    return item;
}

// HTML转义，防止XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 点击弹窗外部关闭
window.onclick = function(event) {
    const modal = document.getElementById('memoModal');
    if (event.target === modal) {
        closeMemoModal();
    }
};

// ============ 背景图片功能 ============

// 打开背景上传
async function uploadBackground() {
    document.getElementById('bgUpload').click();
}

// 处理背景上传
async function handleBgUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    // 检查文件类型
    if (!file.type.startsWith('image/')) {
        alert('请上传图片文件');
        return;
    }

    // 检查文件大小(最大5MB)
    if (file.size > 5 * 1024 * 1024) {
        alert('图片大小不能超过5MB');
        return;
    }

    const reader = new FileReader();
    reader.onload = async function(e) {
        const bgData = e.target.result;
        customBg = bgData;
        document.body.style.background = `url(${bgData}) center/cover no-repeat fixed`;

        // 同步到 Supabase
        if (supabaseClient) {
            try {
                await supabaseClient
                    .from('user_settings')
                    .upsert({
                        user_id: 'default',
                        background_image: bgData,
                        has_custom_bg: true,
                        updated_at: new Date().toISOString()
                    }, {
                        onConflict: 'user_id'
                    });
            } catch (error) {
                console.error('保存背景到 Supabase 失败:', error);
            }
        }

        // 添加自定义背景类
        document.body.classList.add('has-custom-bg');

        alert('背景图片设置成功！\n已保存到云端');
    };
    reader.readAsDataURL(file);
}

// 还原默认背景
async function resetBackground() {
    if (!confirm('确定要还原为默认背景吗？')) return;

    customBg = null;

    // 还原默认紫色渐变背景
    document.body.style.background = 'linear-gradient(135deg, #ff8fd8 0%, #5ab5ff 50%, #64f0c4 100%)';


    // 移除自定义背景类
    document.body.classList.remove('has-custom-bg');

    // 清空文件输入
    document.getElementById('bgUpload').value = '';

    // 同步到 Supabase
    if (supabaseClient) {
        try {
            await supabaseClient
                .from('user_settings')
                .update({
                    background_image: null,
                    has_custom_bg: false,
                    updated_at: new Date().toISOString()
                })
                .eq('user_id', 'default');
        } catch (error) {
            console.error('还原背景到 Supabase 失败:', error);
        }
    }

    alert('已还原为默认背景！');
}


