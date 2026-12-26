/* === 第 2 页：人物信息标签页（替代原右上角弹窗按钮） === */
const PeopleTab = {
    id: 'people',
    label: '人物',
    icon: '👥',

    getBadge(parsedData) {
        const count = (parsedData && Array.isArray(parsedData.people)) ? parsedData.people.length : 0;
        if (count === 0) return '';
        return count > 100 ? '···' : String(count);
    },

    render(container, parsedData) {
        if (!container) return;
        const people = (parsedData && Array.isArray(parsedData.people)) ? parsedData.people : [];
        const isDiary = document.body.getAttribute('data-theme') === 'diary';
        const titleText = isDiary ? '💌 身边的人' : '👥 在场与已记录人物';
        if (people.length === 0) {
            container.innerHTML = `
                <div class="people-tab-wrap">
                    <div class="people-tab-head">
                        <span class="people-tab-title">${titleText}</span>
                        <span>0 人</span>
                    </div>
                    <div class="people-empty">${isDiary ? '周围空空的，没有人哦...' : '当前场景暂无主要人物记录'}</div>
                </div>
            `;
            return;
        }
        const cards = people.map(p => {
            const favNum = Number(p.favorability);
            const favCls = !isNaN(favNum) ? (favNum < 0 ? 'neg' : (favNum >= 50 ? 'high' : '')) : '';
            const favText = (p.favorability !== undefined && p.favorability !== null && p.favorability !== '')
                ? `好感 ${p.favorability}`
                : '好感 -';
            return `
                <div class="person-card">
                    <div class="person-card-top">
                        <span class="person-name">${p.name || '未知'}</span>
                        <span class="person-rel">${p.relationship || '普通'}</span>
                        <span class="person-fav ${favCls}">${favText}</span>
                    </div>
                    ${p.mood ? `<div class="person-row"><strong>心理：</strong>${p.mood}</div>` : ''}
                    ${p.situation ? `<div class="person-row"><strong>动向：</strong>${p.situation}</div>` : ''}
                </div>
            `;
        }).join('');
        container.innerHTML = `
            <div class="people-tab-wrap">
                <div class="people-tab-head">
                    <span class="people-tab-title">${titleText}</span>
                    <span>共 ${people.length} 人</span>
                </div>
                <div class="people-card-list">${cards}</div>
            </div>
        `;
    }
};
