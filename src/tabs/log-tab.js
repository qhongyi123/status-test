/* === 日志独立标签页（紧邻设置按钮左侧） + 主界面可折叠滑动日志栏 === */
const LogTab = {
    id: 'log',
    label: '日志',
    STORAGE_KEY: 'gardenStatus_showLogOnHome',

    isShowOnHome() {
        try {
            return localStorage.getItem(this.STORAGE_KEY) === '1';
        } catch {
            return false;
        }
    },

    setShowOnHome(enabled) {
        try {
            localStorage.setItem(this.STORAGE_KEY, enabled ? '1' : '0');
        } catch {}
    },

    renderItemsHTML(logs) {
        if (!Array.isArray(logs) || logs.length === 0) {
            return `<div class="log-empty">暂无操作日志记录<br/>（签署协议、丢弃物品、渴求跨过 60% 阈值或使用小手机后会自动写入）</div>`;
        }
        const latest = logs[0];
        const history = logs.slice(1);
        const latestHTML = `
            <div class="log-latest-card">
                <span class="log-latest-badge">最新</span>
                <span class="log-text">${String(latest)}</span>
            </div>
        `;
        const historyHTML = history.length > 0
            ? `
                <div class="log-history-title">历史日志</div>
                ${history.map(line => `<div class="log-item"><span class="log-text">${String(line)}</span></div>`).join('')}
            `
            : '';
        return latestHTML + historyHTML;
    },

    render(container, parsedData, onToggleHome) {
        if (!container) return;
        const logs = (parsedData && Array.isArray(parsedData.recentLogs)) ? parsedData.recentLogs : [];
        const showOnHome = this.isShowOnHome();

        container.innerHTML = `
            <div class="log-tab-wrap">
                <div class="log-tab-head">
                    <span class="log-tab-title">📝 操作日志</span>
                    <button type="button" id="toggle-home-log-btn" class="log-toggle-btn ${showOnHome ? 'on' : ''}">
                        ${showOnHome ? '✓ 已在主界面显示' : '+ 在主界面显示'}
                    </button>
                </div>
                <div class="log-hint">记录状态栏与小手机的真实操作（供 AI 只读衔接，删楼自动回退）。</div>
                <div class="log-list-scroll">
                    ${this.renderItemsHTML(logs)}
                </div>
            </div>
        `;

        const btn = container.querySelector('#toggle-home-log-btn');
        if (btn) {
            btn.addEventListener('click', () => {
                const next = !this.isShowOnHome();
                this.setShowOnHome(next);
                this.render(container, parsedData, onToggleHome);
                if (typeof onToggleHome === 'function') onToggleHome(next);
            });
        }
    },

    renderHomeSection(sectionEl, parsedData) {
        if (!sectionEl) return;
        const show = this.isShowOnHome();
        if (!show) {
            sectionEl.style.display = 'none';
            return;
        }
        sectionEl.style.display = '';
        const listEl = sectionEl.querySelector('#home-log-list');
        const logs = (parsedData && Array.isArray(parsedData.recentLogs)) ? parsedData.recentLogs : [];
        if (listEl) listEl.innerHTML = this.renderItemsHTML(logs);
    }
};
