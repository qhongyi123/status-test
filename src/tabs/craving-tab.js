/* === 渴求独立标签页 & 阶梯阈值自动写入日志 === */
const CravingTab = {
    id: 'craving',
    label: '渴求',

    // 阶梯阈值：60% 开始出现原 40% 反应，后续阶梯递增
    TIERS: [
        {
            min: 60,
            key: 60,
            name: '微燥',
            desc: '开始出现轻微燥热与偶发分心，身体对周围异质能量源略微敏感。',
            logText: (v, label) => `[状态栏] ${label}达到 ${v}%（微燥阶段），开始出现轻微燥热与偶发分心。`,
        },
        {
            min: 75,
            key: 75,
            name: '明显躁动',
            desc: '注意力显著分散、体温升高、呼吸变浅，需要主动压制或补能缓解。',
            logText: (v, label) => `[状态栏] ${label}升至 ${v}%（明显躁动阶段），注意力显著分散，亟需补能或压制。`,
        },
        {
            min: 90,
            key: 90,
            name: '强烈侵蚀',
            desc: '理智与自制力明显受侵蚀，靠近目标或异质能量源时极易产生冲动反应。',
            logText: (v, label) => `[状态栏] ${label}达到 ${v}%（强烈侵蚀阶段），理智与自制力开始受到明显影响！`,
        },
        {
            min: 100,
            key: 100,
            name: '过载失控',
            desc: '渴求彻底突破临界点，角色难以维持自我克制，亟待立即干预。',
            logText: (v, label) => `[状态栏] ${label}达到 ${v}%（过载失控阶段），角色已完全受渴求驱使！`,
        },
    ],

    getLabelByType(cravingType) {
        const ct = String(cravingType || '');
        if (ct === 'ET' || ct.includes('以太')) return 'LSP渴求';
        if (ct === 'LSP') return '以太渴求';
        return '渴求度';
    },

    getTier(value) {
        const v = Math.max(0, Math.min(100, Number(value) || 0));
        let matched = null;
        for (const t of this.TIERS) {
            if (v >= t.min) matched = t;
        }
        return matched || {
            min: 0,
            key: 0,
            name: '平稳',
            desc: '当前处于安全范围内，未对心智与行动产生明显影响。',
            logText: null,
        };
    },

    hasDot(parsedData) {
        const val = Number(parsedData && parsedData.user && parsedData.user.cravingVal) || 0;
        return val >= 90;
    },

    // 边沿触发：仅当跨入更高阈值档位时写入一次日志，防刷屏
    _lastTierByChar: {},

    async checkAndLogThreshold(uniqueId, cravingVal, cravingType) {
        const key = String(uniqueId || 'default');
        const val = Math.round(Math.max(0, Math.min(100, Number(cravingVal) || 0)));
        const tier = this.getTier(val);
        const prevKey = this._lastTierByChar[key];

        // 首次观测记录基线；若一开局就 >= 60% 也允许写入一次
        if (prevKey === undefined) {
            this._lastTierByChar[key] = tier.key;
            if (tier.key >= 60 && typeof tier.logText === 'function') {
                const label = this.getLabelByType(cravingType);
                const msg = tier.logText(val, label);
                try {
                    await DataStore.mutateStatData(sd => {
                        const existing = (sd.小手机 && Array.isArray(sd.小手机.近期动态)) ? sd.小手机.近期动态 : [];
                        if (!existing.some(line => String(line).includes(`（${tier.name}阶段）`))) {
                            DataStore.appendLog(sd, msg);
                        }
                    });
                } catch {}
            }
            return;
        }

        if (tier.key === prevKey) return;
        this._lastTierByChar[key] = tier.key;

        const label = this.getLabelByType(cravingType);
        if (tier.key > prevKey && typeof tier.logText === 'function') {
            const msg = tier.logText(val, label);
            try {
                await DataStore.mutateStatData(sd => DataStore.appendLog(sd, msg));
            } catch {}
        } else if (tier.key === 0 && prevKey >= 60) {
            try {
                await DataStore.mutateStatData(sd => DataStore.appendLog(sd, `[状态栏] ${label}回落至 ${val}%（平稳），此前躁动已缓解。`));
            } catch {}
        }
    },

    render(container, parsedData) {
        if (!container) return;
        const user = (parsedData && parsedData.user) || {};
        const val = Math.round(Math.max(0, Math.min(100, Number(user.cravingVal) || 0)));
        const label = this.getLabelByType(user.cravingType);
        const tier = this.getTier(val);
        const recentLogs = (parsedData && Array.isArray(parsedData.recentLogs))
            ? parsedData.recentLogs.filter(s => String(s).includes('渴求'))
            : [];

        const ladderHTML = this.TIERS.map(t => {
            const reached = val >= t.min;
            const current = tier.key === t.key;
            return `
                <div class="craving-step ${reached ? 'reached' : ''} ${current ? 'current' : ''}">
                    <span class="craving-step-mark">${t.min}%</span>
                    <div class="craving-step-body">
                        <div><span class="craving-step-name">${t.name}</span>${current ? '<span style="color:#b8324c;font-size:0.85em;font-weight:700">· 当前</span>' : ''}</div>
                        <div>${t.desc}</div>
                    </div>
                </div>
            `;
        }).join('');

        const logsHTML = recentLogs.length > 0
            ? recentLogs.slice(0, 6).map(line => `<div class="craving-log-item">${line}</div>`).join('')
            : `<div class="craving-log-item" style="opacity:.7">暂无渴求阈值触发记录（达到 60% / 75% / 90% / 100% 时会自动写入日志变量）</div>`;

        container.innerHTML = `
            <div class="craving-tab-wrap">
                <div class="craving-hero">
                    <div class="craving-hero-top">
                        <span class="craving-hero-title">💗 ${label}</span>
                        <span class="craving-tier-pill" data-tier="${tier.key}">${tier.name}</span>
                    </div>
                    <div class="craving-pct-row">
                        <span class="craving-pct-num">${val}%</span>
                        <span class="craving-pct-sub">${tier.key === 0 ? `距离微燥阈值还差 ${60 - val}%` : '已进入影响区间'}</span>
                    </div>
                    <div class="craving-bar-track">
                        <div class="craving-bar-fill" style="width:${val}%"></div>
                    </div>
                    <div class="craving-effect-box">${tier.desc}</div>
                </div>

                <div class="craving-ladder">${ladderHTML}</div>

                <div class="craving-logs-box">
                    <div class="craving-logs-title">📝 渴求阈值日志（AI 可读）</div>
                    ${logsHTML}
                </div>
            </div>
        `;
    }
};
