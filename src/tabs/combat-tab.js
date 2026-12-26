/* === 独立战斗对峙标签页（按主题呈现不同规格：嫩芽/手账卡片、梦幻星穹观测仪、简约极简双栏） === */
const CombatTab = {
    id: 'combat',
    label: '战斗',

    GRADE_RANK: { S: 100, A: 82, B: 64, C: 46, D: 28, 无: 12 },
    LEVEL_POWER: { 无: 0.1, D: 0.5, C: 1, B: 10, A: 50, S: 500 },

    ATTITUDES: [
        { id: '稳重周全', icon: '🛡️', desc: '观察破绽、控场求稳' },
        { id: '全力死战', icon: '🔥', desc: '不计能耗、硬拼到底' },
        { id: '伺机脱身', icon: '💨', desc: '脱身优先、借机抽离' },
        { id: '交涉周旋', icon: '💬', desc: '谈判劝和、交易拖延' },
        { id: '魅惑勾引', icon: '💋', desc: '挑逗撩拨、情欲拿捏' },
        { id: '示弱屈从', icon: '🕊️', desc: '主动示弱、求饶顺从' }
    ],

    _savingAttitude: false,

    isActive(parsedData) {
        const c = parsedData && parsedData.combat;
        if (!c) return false;
        const hasAllies = c.allies && Object.keys(c.allies).length > 0;
        const hasEnemies = c.enemies && Object.keys(c.enemies).length > 0;
        return c.status === '即将交战' || hasAllies || hasEnemies;
    },

    hasDot(parsedData) {
        const c = parsedData && parsedData.combat;
        return Boolean(c && c.status === '即将交战');
    },

    getThemeId(opts) {
        if (opts && opts.themeId) return opts.themeId;
        const wrap = document.getElementById('status-card-wrapper');
        return (wrap && wrap.getAttribute('data-theme')) || 'sprout';
    },

    evaluateWinRate(combat, user) {
        const allies = Object.entries((combat && combat.allies) || {});
        const enemies = Object.entries((combat && combat.enemies) || {});
        const uName = String((user && user.name) || '').trim();
        const uVarName = String((user && user.varName) || '').trim();
        const doc = (user && user.doc) || {};

        const calcSide = (list, isAlly) => {
            let sum = 0;
            for (const [name, rawLv] of list) {
                const lv = String(rawLv || '无').trim();
                let pw = typeof this.LEVEL_POWER[lv] === 'number' ? this.LEVEL_POWER[lv] : 1;
                if (isAlly && ((uName && name === uName) || (uVarName && name === uVarName))) {
                    const prog = Math.max(0, Math.min(100, Number(user.powerPercent || 0)));
                    pw *= (0.85 + 0.3 * prog / 100);
                    if (doc.dpState === '未觉醒' || doc.dpState === '空置') {
                        pw *= 0.2;
                    } else if (lv !== '无') {
                        const en = Math.max(0, Math.min(100, Number(doc.energyRemain ?? 100)));
                        pw *= (en <= 20 ? 0.5 : (0.7 + 0.3 * en / 100));
                    }
                    if (doc.type === '邪恶以太') {
                        pw *= 1.8;
                    }
                }
                sum += pw;
            }
            return Math.max(0.1, sum);
        };

        const allyPow = calcSide(allies, true);
        const enemyPow = calcSide(enemies, false);
        const winRate = Math.max(0, Math.min(100, Math.round((allyPow / (allyPow + enemyPow)) * 100)));
        const tier = winRate >= 80 ? '碾压优势' : (winRate >= 60 ? '我方占优' : (winRate >= 40 ? '势均力敌' : (winRate >= 20 ? '敌强我弱' : '绝对劣势')));
        return {
            allyPow: Math.round(allyPow * 10) / 10,
            enemyPow: Math.round(enemyPow * 10) / 10,
            winRate,
            tier
        };
    },

    async selectAttitude(attId) {
        if (this._savingAttitude) return;
        const valid = this.ATTITUDES.find(a => a.id === attId);
        if (!valid) return;
        this._savingAttitude = true;
        try {
            await DataStore.mutateStatData(sd => {
                sd.战斗 = sd.战斗 || { 状态: '未交战', 我方队伍: {}, 敌方队伍: {} };
                sd.战斗.交战态度 = valid.id;
            });
            DataStore.toast('success', `交战态度已设为「${valid.id}」`);
        } catch (err) {
            console.error('[CombatTab.selectAttitude]', err);
            DataStore.toast('error', '交战态度写入失败');
        } finally {
            this._savingAttitude = false;
        }
    },

    renderUnits(entries, side) {
        if (!entries || entries.length === 0) {
            return `<div class="combat-unit-empty">暂无单位</div>`;
        }
        return entries.map(([name, lv]) => {
            const grade = lv || '无';
            const pct = this.GRADE_RANK[grade] ?? 20;
            const gCls = ['S', 'A', 'B', 'C', 'D'].includes(grade) ? `g-${grade.toLowerCase()}` : 'g-none';
            return `
                <div class="combat-unit ${side}">
                    <div class="combat-unit-top">
                        <span class="combat-unit-name">${name}</span>
                        <span class="combat-unit-grade ${gCls}">${grade}</span>
                    </div>
                    <div class="combat-unit-bar">
                        <div class="combat-unit-fill ${side}" style="width:${pct}%"></div>
                    </div>
                </div>
            `;
        }).join('');
    },

    renderDream(ctx) {
        const { combat, allies, enemies, evalRes, currentAtt, isEngaged, hasUnits } = ctx;
        const pct = hasUnits ? evalRes.winRate : 50;
        const r = 46;
        const circ = 2 * Math.PI * r;
        const allyLen = (circ * pct) / 100;
        const enemyLen = Math.max(0, circ - allyLen);

        const renderWingUnits = (list, side) => {
            if (!list.length) return `<div class="dream-cb-empty">暂无单位</div>`;
            return list.map(([name, lv]) => {
                const grade = lv || '无';
                const barPct = this.GRADE_RANK[grade] ?? 20;
                return `
                    <div class="dream-cb-unit ${side}">
                        <div class="dream-cb-unit-row">
                            <span class="dream-cb-gem ${side}">${grade}</span>
                            <span class="dream-cb-uname">${name}</span>
                        </div>
                        <div class="dream-cb-track">
                            <div class="dream-cb-fill ${side}" style="width:${barPct}%"></div>
                        </div>
                    </div>
                `;
            }).join('');
        };

        const attPills = this.ATTITUDES.map(a => `
            <button type="button" class="dream-cb-att-pill ${a.id === currentAtt ? 'active' : ''}" data-att="${a.id}">
                <span class="dream-cb-att-top"><span class="dream-cb-att-ico">${a.icon}</span><span>${a.id}</span></span>
                <span class="dream-cb-att-desc">${a.desc}</span>
            </button>
        `).join('');

        return `
            <div class="dream-combat-wrap">
                <div class="dream-cb-orrery ${isEngaged ? 'engaged' : ''}">
                    <div class="dream-cb-side-stat ally">
                        <span class="dream-cb-side-lbl">我方</span>
                        <span class="dream-cb-side-num">${allies.length} 人</span>
                        ${hasUnits ? `<span class="dream-cb-side-pow">战力 ${evalRes.allyPow}</span>` : ''}
                    </div>

                    <div class="dream-cb-dial">
                        <div class="dream-cb-orbit" aria-hidden="true"></div>
                        <svg class="dream-cb-svg" viewBox="0 0 120 120" aria-hidden="true">
                            <defs>
                                <linearGradient id="dreamAllyArc" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stop-color="#00e5ff" />
                                    <stop offset="100%" stop-color="#a77df5" />
                                </linearGradient>
                                <linearGradient id="dreamEnemyArc" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stop-color="#ff7b9c" />
                                    <stop offset="100%" stop-color="#b84a7c" />
                                </linearGradient>
                            </defs>
                            <circle class="dream-cb-ring-bg" cx="60" cy="60" r="${r}" />
                            <circle class="dream-cb-arc enemy" cx="60" cy="60" r="${r}"
                                stroke="url(#dreamEnemyArc)"
                                stroke-dasharray="${enemyLen.toFixed(1)} ${circ.toFixed(1)}"
                                stroke-dashoffset="${(-allyLen).toFixed(1)}" />
                            <circle class="dream-cb-arc ally" cx="60" cy="60" r="${r}"
                                stroke="url(#dreamAllyArc)"
                                stroke-dasharray="${allyLen.toFixed(1)} ${circ.toFixed(1)}"
                                stroke-dashoffset="0" />
                        </svg>
                        <div class="dream-cb-center">
                            <span class="dream-cb-pct">${hasUnits ? `${evalRes.winRate}%` : '—'}</span>
                            <span class="dream-cb-sub">${hasUnits ? evalRes.tier : '待机'}</span>
                        </div>
                        <span class="dream-cb-state-chip ${isEngaged ? 'engaged' : ''}">${combat.status || '未交战'}</span>
                    </div>

                    <div class="dream-cb-side-stat enemy">
                        <span class="dream-cb-side-lbl">敌方</span>
                        <span class="dream-cb-side-num">${enemies.length} 人</span>
                        ${hasUnits ? `<span class="dream-cb-side-pow">战力 ${evalRes.enemyPow}</span>` : ''}
                    </div>
                </div>

                <div class="dream-cb-wings">
                    <div class="dream-cb-wing ally">
                        <div class="dream-cb-wing-head">我方阵容</div>
                        <div class="dream-cb-wing-list">${renderWingUnits(allies, 'ally')}</div>
                    </div>
                    <div class="dream-cb-axis" aria-hidden="true"></div>
                    <div class="dream-cb-wing enemy">
                        <div class="dream-cb-wing-head">敌方阵容</div>
                        <div class="dream-cb-wing-list">${renderWingUnits(enemies, 'enemy')}</div>
                    </div>
                </div>

                <div class="dream-cb-att-section">
                    <div class="dream-cb-att-head">
                        <span class="dream-cb-att-title">交战态度</span>
                        <span class="dream-cb-att-cur">当前：${currentAtt}</span>
                    </div>
                    <div class="dream-cb-att-grid">${attPills}</div>
                </div>
            </div>
        `;
    },

    renderMinimal(ctx) {
        const { combat, allies, enemies, evalRes, currentAtt, isEngaged, hasUnits } = ctx;
        const segTotal = 20;
        const allySegs = hasUnits ? Math.round((evalRes.winRate / 100) * segTotal) : 10;
        let segHtml = '';
        for (let i = 0; i < segTotal; i++) {
            segHtml += `<span class="min-cb-seg ${i < allySegs ? 'ally' : 'enemy'}"></span>`;
        }

        const renderRows = (list, side) => {
            if (!list.length) return `<div class="min-cb-empty">暂无单位</div>`;
            return list.map(([name, lv]) => {
                const grade = lv || '无';
                const pct = this.GRADE_RANK[grade] ?? 20;
                return `
                    <div class="min-cb-unit-row ${side}">
                        <span class="min-cb-grade ${side}">${grade}</span>
                        <span class="min-cb-uname">${name}</span>
                        <span class="min-cb-bar"><i style="width:${pct}%"></i></span>
                    </div>
                `;
            }).join('');
        };

        const attRows = this.ATTITUDES.map(a => {
            const active = a.id === currentAtt;
            return `
                <button type="button" class="min-cb-att-row ${active ? 'active' : ''}" data-att="${a.id}">
                    <span class="min-cb-att-mark">${active ? '▸' : '·'}</span>
                    <span class="min-cb-att-name">${a.id}</span>
                    <span class="min-cb-att-desc">${a.desc}</span>
                </button>
            `;
        }).join('');

        return `
            <div class="min-combat-wrap">
                <div class="min-cb-head ${isEngaged ? 'engaged' : ''}">
                    <div class="min-cb-head-top">
                        <div class="min-cb-title-group">
                            <span class="min-cb-title">战况推演</span>
                            <span class="min-cb-pill ${isEngaged ? 'engaged' : ''}">${combat.status || '未交战'}</span>
                        </div>
                        <span class="min-cb-rate">${hasUnits ? `${evalRes.tier} · 胜算 ${evalRes.winRate}%` : '暂无交锋'}</span>
                    </div>
                    <div class="min-cb-segbar" aria-hidden="true">${segHtml}</div>
                    <div class="min-cb-head-foot">
                        <span class="is-ally">我方 ${allies.length} 人${hasUnits ? `（战力 ${evalRes.allyPow}）` : ''}</span>
                        <span class="is-enemy">敌方 ${enemies.length} 人${hasUnits ? `（战力 ${evalRes.enemyPow}）` : ''}</span>
                    </div>
                </div>

                <div class="min-cb-grid">
                    <div class="min-cb-col-roster">
                        <div class="min-cb-mod">
                            <div class="min-cb-mod-head ally">我方阵容<span>${allies.length}</span></div>
                            <div class="min-cb-mod-body">${renderRows(allies, 'ally')}</div>
                        </div>
                        <div class="min-cb-mod">
                            <div class="min-cb-mod-head enemy">敌方阵容<span>${enemies.length}</span></div>
                            <div class="min-cb-mod-body">${renderRows(enemies, 'enemy')}</div>
                        </div>
                    </div>

                    <div class="min-cb-col-stance">
                        <div class="min-cb-mod full">
                            <div class="min-cb-mod-head stance">交战态度<span>${currentAtt}</span></div>
                            <div class="min-cb-att-list">${attRows}</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    renderStandard(ctx) {
        const { combat, allies, enemies, evalRes, currentAtt, isEngaged, hasUnits } = ctx;
        const barPct = hasUnits ? evalRes.winRate : 50;

        const attButtonsHtml = this.ATTITUDES.map(a => `
            <button type="button" class="combat-att-btn ${a.id === currentAtt ? 'active' : ''}" data-att="${a.id}">
                <span class="combat-att-name">${a.icon} ${a.id}</span>
                <span class="combat-att-desc">${a.desc}</span>
            </button>
        `).join('');

        return `
            <div class="combat-tab-wrap">
                <div class="combat-head-card ${isEngaged ? 'engaged' : ''}">
                    <div class="combat-head-row">
                        <span class="combat-head-title">⚔️ 战况总览</span>
                        <div class="combat-head-badges">
                            ${hasUnits ? `<span class="combat-win-badge">${evalRes.tier} · 胜算 ${evalRes.winRate}%</span>` : ''}
                            <span class="combat-status-pill ${isEngaged ? 'engaged' : ''}">${combat.status || '未交战'}</span>
                        </div>
                    </div>
                    <div class="combat-vs-bar">
                        <div class="combat-vs-ally" style="width:${barPct}%"></div>
                    </div>
                    <div class="combat-vs-meta">
                        <span class="is-ally">我方 ${allies.length} 人${hasUnits ? ` (${evalRes.allyPow})` : ''}</span>
                        <span class="combat-vs-text">对阵</span>
                        <span class="is-enemy">敌方 ${enemies.length} 人${hasUnits ? ` (${evalRes.enemyPow})` : ''}</span>
                    </div>
                </div>

                <div class="combat-attitude-card">
                    <div class="combat-attitude-head">
                        <span class="combat-attitude-title">🎯 交战态度</span>
                        <span class="combat-attitude-cur">当前：${currentAtt}</span>
                    </div>
                    <div class="combat-att-grid">${attButtonsHtml}</div>
                </div>

                <div class="combat-sides">
                    <div class="combat-side-card ally">
                        <div class="combat-side-head">我方阵容</div>
                        <div class="combat-unit-list">${this.renderUnits(allies, 'ally')}</div>
                    </div>
                    <div class="combat-side-card enemy">
                        <div class="combat-side-head">敌方阵容</div>
                        <div class="combat-unit-list">${this.renderUnits(enemies, 'enemy')}</div>
                    </div>
                </div>
            </div>
        `;
    },

    render(container, parsedData, opts) {
        if (!container) return;
        const combat = (parsedData && parsedData.combat) || { status: '未交战', attitude: '稳重周全', allies: {}, enemies: {} };
        const user = (parsedData && parsedData.user) || {};
        const allies = Object.entries(combat.allies || {});
        const enemies = Object.entries(combat.enemies || {});
        const evalRes = this.evaluateWinRate(combat, user);
        const currentAtt = this.ATTITUDES.some(a => a.id === combat.attitude) ? combat.attitude : '稳重周全';
        const isEngaged = combat.status === '即将交战';
        const hasUnits = allies.length > 0 || enemies.length > 0;
        const themeId = this.getThemeId(opts);

        const ctx = { combat, user, allies, enemies, evalRes, currentAtt, isEngaged, hasUnits };
        if (themeId === 'dream') {
            container.innerHTML = this.renderDream(ctx);
        } else if (themeId === 'minimal') {
            container.innerHTML = this.renderMinimal(ctx);
        } else {
            container.innerHTML = this.renderStandard(ctx);
        }

        container.querySelectorAll('[data-att]').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetAtt = btn.getAttribute('data-att');
                if (targetAtt && targetAtt !== currentAtt) {
                    this.selectAttitude(targetAtt);
                }
            });
        });
    }
};
