/* === 核心数据层：统一读写当前楼层 stat_data 与日志变量 === */
const DataStore = {
    onMutated: null,

    getMessageTarget() {
        const msgId = typeof getCurrentMessageId === 'function' ? getCurrentMessageId() : 'latest';
        if (typeof Mvu !== 'undefined' && typeof Mvu.getMvuData === 'function') {
            try {
                const cur = Mvu.getMvuData({ type: 'message', message_id: msgId });
                if (this.unwrapStatData(cur)) return { type: 'message', message_id: msgId };
            } catch {}
            try {
                const lat = Mvu.getMvuData({ type: 'message', message_id: 'latest' });
                if (this.unwrapStatData(lat)) return { type: 'message', message_id: 'latest' };
            } catch {}
        }
        return { type: 'message', message_id: msgId };
    },

    unwrapStatData(value) {
        const data = value && (value.stat_data || value);
        return data && typeof data === 'object' &&
            ['主角', 'user', '任务', 'tasks', '角色', 'characters', '战斗', '特殊界面'].some(key => key in data)
            ? data : null;
    },

    readStatData(eventData) {
        const sources = [];
        if (eventData) sources.push(() => eventData);
        if (typeof Mvu !== 'undefined' && typeof Mvu.getMvuData === 'function') {
            if (typeof getCurrentMessageId === 'function') {
                sources.push(() => Mvu.getMvuData({ type: 'message', message_id: getCurrentMessageId() }));
            }
            sources.push(() => Mvu.getMvuData({ type: 'message', message_id: 'latest' }));
        }
        if (typeof getVariables === 'function') {
            sources.push(() => getVariables({ type: 'message', message_id: typeof getCurrentMessageId === 'function' ? getCurrentMessageId() : 'latest' }));
            sources.push(() => getVariables({ type: 'message', message_id: 'latest' }));
        }
        if (typeof getAllVariables === 'function') {
            sources.push(() => getAllVariables());
        }
        for (const read of sources) {
            try {
                const data = this.unwrapStatData(read());
                if (data) return data;
            } catch (error) {
                console.debug('Status variable source unavailable:', error);
            }
        }
        return null;
    },

    async mutateStatData(mutator) {
        const target = this.getMessageTarget();
        let mvuObj = null;
        if (typeof Mvu !== 'undefined' && typeof Mvu.getMvuData === 'function') {
            try { mvuObj = Mvu.getMvuData(target); } catch {}
        }
        if (!mvuObj && typeof getVariables === 'function') {
            try { mvuObj = getVariables(target); } catch {}
        }
        if (!mvuObj || typeof mvuObj !== 'object') mvuObj = {};

        const baseSd = this.unwrapStatData(mvuObj) || {};
        const sd = JSON.parse(JSON.stringify(baseSd));
        const shouldContinue = mutator(sd);
        if (shouldContinue === false) return sd;

        mvuObj.stat_data = sd;
        let written = false;

        if (typeof Mvu !== 'undefined' && typeof Mvu.replaceMvuData === 'function') {
            try {
                await Mvu.replaceMvuData(mvuObj, target);
                written = true;
            } catch (e) {
                console.warn('[DataStore] Mvu.replaceMvuData failed:', e);
            }
        }

        // 双重保险：同时用 insertOrAssignVariables / replaceVariables 确保真实楼层落盘
        const helperReplace = typeof replaceVariables === 'function'
            ? replaceVariables
            : (typeof TavernHelper !== 'undefined' && typeof TavernHelper.replaceVariables === 'function' ? TavernHelper.replaceVariables.bind(TavernHelper) : null);
        const helperInsert = typeof insertOrAssignVariables === 'function'
            ? insertOrAssignVariables
            : (typeof TavernHelper !== 'undefined' && typeof TavernHelper.insertOrAssignVariables === 'function' ? TavernHelper.insertOrAssignVariables.bind(TavernHelper) : null);

        if (!written && helperReplace) {
            try {
                await helperReplace(mvuObj, target);
                written = true;
            } catch (e) {
                console.warn('[DataStore] replaceVariables failed:', e);
            }
        }
        if (helperInsert) {
            try {
                await helperInsert({ stat_data: sd }, target);
            } catch (e) {
                console.warn('[DataStore] insertOrAssignVariables sync note:', e);
            }
        }

        // 真实酒馆中 replaceMvuData 不会自动触发 VARIABLE_UPDATE_ENDED，必须主动刷新 UI
        if (typeof this.onMutated === 'function') {
            this.onMutated(sd);
        }
        return sd;
    },

    appendLog(sd, text) {
        sd.小手机 = sd.小手机 || { 待触发事件: {}, 持续状态: { 花粉邀约信号: '无', 花之网热度: '无' }, 近期动态: [] };
        if (!Array.isArray(sd.小手机.近期动态)) sd.小手机.近期动态 = [];
        sd.小手机.近期动态.unshift(String(text || ''));
        sd.小手机.近期动态 = sd.小手机.近期动态.slice(0, 12);
    },

    getHostUserName() {
        const frames = [window];
        try { if (window.parent && window.parent !== window) frames.push(window.parent); } catch {}
        try { if (window.top && window.top !== window && window.top !== window.parent) frames.push(window.top); } catch {}
        const normalize = (v) => {
            if (typeof v !== 'string') return '';
            const s = v.trim();
            if (!s || s === '{{user}}' || s === '未知') return '';
            return s;
        };
        for (const f of frames) {
            try {
                const st = f.SillyTavern;
                const ctx = st && typeof st.getContext === 'function' ? st.getContext() : null;
                if (ctx) {
                    const n1 = normalize(ctx.name1);
                    if (n1) return n1;
                    if (ctx.persona && typeof ctx.persona === 'object') {
                        const pn = normalize(ctx.persona.name);
                        if (pn) return pn;
                    }
                    if (typeof ctx.substituteParams === 'function') {
                        const sub = normalize(ctx.substituteParams('{{user}}'));
                        if (sub) return sub;
                    }
                }
            } catch {}
            try {
                if (typeof f.substituteParams === 'function') {
                    const sub = normalize(f.substituteParams('{{user}}'));
                    if (sub) return sub;
                }
            } catch {}
            try {
                if (f.TavernHelper && typeof f.TavernHelper.substitudeMacros === 'function') {
                    const sub = normalize(f.TavernHelper.substitudeMacros('{{user}}'));
                    if (sub) return sub;
                }
            } catch {}
        }
        return '';
    },

    toast(type, msg) {
        if (typeof toastr !== 'undefined' && typeof toastr[type] === 'function') {
            toastr[type](msg);
        }
    }
};
