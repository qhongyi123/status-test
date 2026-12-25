/* === 特殊开局前端：s101 花园失职补偿与身份处置协议 === */
const SpecialContractS101 = {
    type: 'garden_contract_s101',
    tabLabel: '协议',
    tabIcon: '',

    isPending(sp) {
        return Boolean(sp && sp.状态 !== '已签署');
    },

    render(container, sp) {
        const isSigned = sp.状态 === '已签署';
        if (isSigned) {
            const routeLabel = sp.选择 === 'leave'
                ? '方案 A · 离开花园（巨额补偿）'
                : '方案 B · 留在花园（见习巡防官）';
            container.innerHTML = `
                <div class="special-contract-card">
                    <div class="contract-header">
                        <span class="contract-title">📜 花园失职补偿与身份处置协议</span>
                        <span class="contract-badge signed">已签署</span>
                    </div>
                    <div class="contract-signed-box">
                        已生效选项：<strong>${routeLabel}</strong><br/>
                        对应补偿金、任务与线索已同步写入当前楼层状态与日志变量。
                    </div>
                </div>
            `;
            return;
        }
        container.innerHTML = `
            <div class="special-contract-card">
                <div class="contract-header">
                    <span class="contract-title">📜 花园失职补偿与身份处置协议</span>
                    <span class="contract-badge">待签署</span>
                </div>
                <div class="contract-desc">
                    鉴于后巷误判已造成不可逆转化，花园提供以下两套处置方案。签字后将立即调整花园币、身份、物品与任务线索，并记入日志变量（仅限一次）。
                </div>
                <div class="contract-options">
                    <div class="contract-opt">
                        <div class="contract-opt-title">方案 A · 离开花园</div>
                        <div class="contract-opt-money">花园币 +500,000</div>
                        <div class="contract-opt-list">恢复普通市民身份，获得巨额封口补偿黑卡与新户籍；失去组织庇护，暗中独自追凶。</div>
                        <button type="button" class="contract-btn alt" data-contract-route="leave">签字：离开花园</button>
                    </div>
                    <div class="contract-opt">
                        <div class="contract-opt-title">方案 B · 留在花园</div>
                        <div class="contract-opt-money">花园币 +30,000</div>
                        <div class="contract-opt-list">就任「特例见习巡防官」，可赴花萼层花棘武装部领制服，并免费赴花冠层滋养院适配领取一枚制式欲望体。</div>
                        <button type="button" class="contract-btn" data-contract-route="stay">签字：留在花园</button>
                    </div>
                </div>
            </div>
        `;
        container.querySelectorAll('[data-contract-route]').forEach(btn => {
            btn.addEventListener('click', () => this.sign(btn.getAttribute('data-contract-route')));
        });
    },

    _signing: false,

    async sign(route) {
        if (route !== 'leave' && route !== 'stay') return;
        if (this._signing) return;
        this._signing = true;
        try {
            let skipped = false;
            await DataStore.mutateStatData(sd => {
                if (sd.特殊界面 && sd.特殊界面.状态 === '已签署') {
                    skipped = true;
                    return false;
                }
                sd.经济 = sd.经济 || { 花园币: 3000, 工作积分: 0, 影子金币: 0 };
                sd.主角 = sd.主角 || {};
                sd.主角.物品栏 = sd.主角.物品栏 || {};
                sd.任务 = sd.任务 || {};
                delete sd.任务['签署花园失职处置协议'];

                if (route === 'leave') {
                    sd.经济.花园币 = (Number(sd.经济.花园币) || 0) + 500000;
                    sd.主角.真实身份 = '普通市民（持有花园封口补偿）';
                    sd.主角.物品栏['补偿金黑卡'] = { 数量: 1, 信息: '内含 500,000 花园币失职补偿金的不记名卡' };
                    sd.主角.物品栏['新身份档案'] = { 数量: 1, 信息: '由花园协调东京圣女市政厅一条龙签发的合法户籍与学籍证明' };
                    sd.任务['追查后巷真凶'] = {
                        难度: 'A',
                        状态: '进行中',
                        期限: '无',
                        报酬: '查明真凶底细并讨回公道',
                        简述: '[1/3] 初步查找后巷那名神秘民间引欲人的外貌与体貌线索。',
                        线索: '去圣女警察局查监控'
                    };
                    sd.特殊界面 = { 类型: 'garden_contract_s101', 状态: '已签署', 选择: 'leave' };
                    DataStore.appendLog(sd, '[状态栏] 向桐生真琴签署《花园失职处置协议》，选择【离开花园】，花园币 +500,000，已获得新身份档案与补偿金黑卡。');
                } else {
                    sd.经济.花园币 = (Number(sd.经济.花园币) || 0) + 30000;
                    sd.主角.真实身份 = '东京雏菊总部 · 特例见习巡防官';
                    sd.主角.物品栏['见习花之证'] = { 数量: 1, 信息: '特例见习巡防官身份徽章，内嵌加密通讯' };
                    sd.主角.物品栏['滋养院欲望体适配凭证'] = { 数量: 1, 信息: '桐生真琴特批凭证，可至花冠层滋养院东翼免费适配并领取一枚制式欲望体' };
                    sd.任务['见习巡防官适应考核'] = {
                        难度: 'D',
                        状态: '进行中',
                        期限: '7天',
                        报酬: '正式巡防官资格与工作积分',
                        简述: '[1/3] 前往花萼层花棘武装部领取见习制服，并凭凭证前往花冠层滋养院东翼适配领取制式欲望体。',
                        线索: '先去花萼层「花棘武装部」领装备，再去花冠层「滋养院」东翼领欲望体'
                    };
                    sd.任务['追查后巷真凶'] = {
                        难度: 'A',
                        状态: '进行中',
                        期限: '30天',
                        报酬: '揪出商业街后巷的神秘民间引欲人并讨回公道',
                        简述: '[1/3] 初步查找后巷那名神秘民间引欲人的外貌与体貌线索。',
                        线索: '去圣女警察局查监控'
                    };
                    sd.特殊界面 = { 类型: 'garden_contract_s101', 状态: '已签署', 选择: 'stay' };
                    DataStore.appendLog(sd, '[状态栏] 向桐生真琴签署《花园失职处置协议》，选择【留在花园】，花园币 +30,000，获得见习花之证与滋养院欲望体适配凭证。');
                }
            });
            if (!skipped) {
                DataStore.toast('success', route === 'leave' ? '已签署【离开花园】，花园币 +500,000' : '已签署【留在花园】，花园币 +30,000');
            }
        } catch (err) {
            console.error('[SignContract]', err);
            DataStore.toast('error', '协议签署失败');
        } finally {
            this._signing = false;
        }
    }
};
