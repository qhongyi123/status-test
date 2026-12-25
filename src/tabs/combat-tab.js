/* === 独立战斗对峙标签页（替代原主界面丑黑战斗横幅） === */
const CombatTab = {
    id: 'combat',
    label: '战斗',

    GRADE_RANK: { S: 100, A: 82, B: 64, C: 46, D: 28, 无: 12 },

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

    render(container, parsedData) {
        if (!container) return;
        const combat = (parsedData && parsedData.combat) || { status: '未交战', allies: {}, enemies: {} };
        const allies = Object.entries(combat.allies || {});
        const enemies = Object.entries(combat.enemies || {});
        const total = Math.max(1, allies.length + enemies.length);
        const allyRatio = Math.round((allies.length / total) * 100);

        const isEngaged = combat.status === '即将交战';
        container.innerHTML = `
            <div class="combat-tab-wrap">
                <div class="combat-head-card ${isEngaged ? 'engaged' : ''}">
                    <div class="combat-head-row">
                        <span class="combat-head-title">⚔️ 战况总览</span>
                        <span class="combat-status-pill ${isEngaged ? 'engaged' : ''}">${combat.status || '未交战'}</span>
                    </div>
                    <div class="combat-vs-bar">
                        <div class="combat-vs-ally" style="width:${allyRatio}%"></div>
                    </div>
                    <div class="combat-vs-meta">
                        <span class="is-ally">我方 ${allies.length} 人</span>
                        <span class="combat-vs-text">VS</span>
                        <span class="is-enemy">敌方 ${enemies.length} 人</span>
                    </div>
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
    }
};
