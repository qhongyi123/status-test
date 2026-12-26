/* === 引欲详情独立标签页 === */
const DocTab = {
    id: 'doc',
    label: '引欲',

    render(container, parsedData) {
        if (!container) return;
        const user = (parsedData && parsedData.user) || {};
        const doc = user.doc || {};
        const isDiary = document.body.getAttribute('data-theme') === 'diary';

        if (!doc.status) {
            container.innerHTML = `
                <div class="doc-tab-wrap">
                    <div class="doc-unawakened-card">
                        <div class="doc-unawakened-icon">${isDiary ? '🌸' : '🌱'}</div>
                        <div class="doc-unawakened-title">${isDiary ? '还没有引欲哦...' : '尚未引欲'}</div>
                        <div class="doc-unawakened-desc">
                            当前角色尚未觉醒欲宫，暂无可用的引欲体系、欲望体与能量回路信息。
                        </div>
                        <div class="doc-unawakened-meta">
                            <span>欲宫状态：<strong>${doc.dpState || '未觉醒'}</strong></span>
                            <span>能量类型：<strong>${doc.type || '无'}</strong></span>
                            <span>当前渴求度：<strong>${Math.round(Number(user.cravingVal) || 0)}%</strong></span>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const doListHTML = (doc.do_list || []).map(e => {
            const isAwake = e.status === '唤醒' || e.status === 'awake';
            return `
                <div class="do-card">
                    <div class="do-head">
                        <div class="do-name">${e.name}</div>
                        <div class="do-power">${isAwake ? '⚡ 唤醒' : '💤 休眠'}</div>
                    </div>
                    <div class="do-desc">${e.value}</div>
                </div>
            `;
        }).join('');

        const energyText = (doc.energy && doc.energy.cap > 0)
            ? `${doc.energy.available || 0} <span style="font-size:0.8em;color:#aaa">/ ${doc.energy.cap}</span>`
            : `${doc.energyRemain ?? 0}<span style="font-size:0.8em;color:#aaa">%</span>`;
        const dpTypeText = (doc.dp && doc.dp.type)
            ? doc.dp.type
            : (doc.type && doc.type !== '无' ? `${doc.type}欲宫` : '未知');
        const dpStateText = doc.dpState ? ` · ${doc.dpState}` : '';

        container.innerHTML = `
            <div class="doc-tab-wrap">
                <div class="chaos-container">
                    <div class="chaos-header">
                        <h2>${isDiary ? '✨ DOC 手账 ✨' : 'DOC PROTOCOL'}</h2>
                        <div class="chaos-badge"><span>${doc.type || '未知'}引欲人 [ Lv.${doc.level || '?'} ]</span></div>
                    </div>
                    <div class="chaos-block c-energy">
                        <span class="c-label">${isDiary ? `能量 (${(doc.energy && doc.energy.type) || doc.type || 'N/A'})` : `ENERGY: ${(doc.energy && doc.energy.type) || doc.type || 'N/A'}`}</span>
                        <span class="c-value">${energyText}</span>
                    </div>
                    <div class="chaos-block c-dp">
                        <span class="c-label">${isDiary ? `欲宫类型 (${dpTypeText}${dpStateText})` : `DP CORE: ${dpTypeText}${dpStateText}`}</span>
                        <span class="c-value">欲宫内已寄存 ${(doc.do_list || []).length} 个欲望体</span>
                    </div>
                    <div class="c-list">
                        <span class="c-label" style="padding-left:10px">${isDiary ? '/// 能力列表' : '/// DO_MODULES'}</span>
                        ${doListHTML || `<span style="padding-left:10px;color:#aaa">${isDiary ? '暂无能力记录' : 'NO MODULES DETECTED'}</span>`}
                    </div>
                </div>
            </div>
        `;
    }
};
