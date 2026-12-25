/* === 核心数据层：统一读写当前楼层 stat_data 与日志变量 === */
const DataStore = {
    getMessageId() {
        return typeof getCurrentMessageId === 'function' ? getCurrentMessageId() : 'latest';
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
            sources.push(() => getVariables({ type: 'message', message_id: this.getMessageId() }));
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
        const msgId = this.getMessageId();
        const mvuObj = (typeof Mvu !== 'undefined' && typeof Mvu.getMvuData === 'function')
            ? (Mvu.getMvuData({ type: 'message', message_id: msgId }) || {})
            : {};
        const sd = mvuObj.stat_data ? JSON.parse(JSON.stringify(mvuObj.stat_data)) : {};
        mutator(sd);
        if (typeof Mvu !== 'undefined' && typeof Mvu.replaceMvuData === 'function') {
            await Mvu.replaceMvuData({ ...mvuObj, stat_data: sd }, { type: 'message', message_id: msgId });
        }
        return sd;
    },

    appendLog(sd, text) {
        sd.小手机 = sd.小手机 || { 待触发事件: {}, 持续状态: { 花粉邀约信号: '无', 花之网热度: '无' }, 近期动态: [] };
        if (!Array.isArray(sd.小手机.近期动态)) sd.小手机.近期动态 = [];
        sd.小手机.近期动态.unshift(String(text || ''));
        sd.小手机.近期动态 = sd.小手机.近期动态.slice(0, 12);
    },

    toast(type, msg) {
        if (typeof toastr !== 'undefined' && typeof toastr[type] === 'function') {
            toastr[type](msg);
        }
    }
};
