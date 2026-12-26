/* === 数据解析器：将原始 stat_data 转为前端统一视图模型 === */
const Parser = {
    cleanStr(str, hostUserName) {
        if (typeof str !== 'string') return str;
        let out = str.replace(/__DOT__/g, '.').replace(/__SPACE__/g, ' ');
        if (hostUserName) {
            out = out.replace(/\{\{user\}\}/gi, hostUserName);
        }
        return out;
    },

    deriveRelation(relField, favorability) {
        if (relField && typeof relField === 'string' && relField !== '未知') return relField;
        const fav = parseInt(favorability) || 0;
        if (fav >= 60) return '亲密';
        if (fav >= 30) return '友好';
        if (fav >= 0) return '普通';
        if (fav >= -30) return '冷淡';
        return '敌对';
    },

    parseData(data) {
        const p = {
            user: {},
            tasks: [],
            people: [],
            combat: { status: '未交战', attitude: '稳重周全', allies: {}, enemies: {} },
            economy: { gardenCoin: 0, workPoints: 0, shadowCoin: 0 },
            recentLogs: [],
            special: null,
        };
        if (!data) return p;

        const hostUserName = (typeof DataStore !== 'undefined' && typeof DataStore.getHostUserName === 'function')
            ? DataStore.getHostUserName()
            : '';
        const clean = (s) => this.cleanStr(s, hostUserName);
        const u = data.主角 || data.user || {};
        const docNew = u.引欲体系;
        const docOld = u.DOC || {};
        const dpOld = docOld.DP || {};

        const dpState = docNew ? (docNew.欲宫状态 || '未觉醒') : (docOld.Status ? '激活' : '未觉醒');
        const hasDoc = docNew ? (dpState !== '未觉醒') : Boolean(docOld.Status);
        const energyType = docNew ? (docNew.能量类型 || '无') : (docOld.type || '无');
        const level = docNew ? (docNew.引欲等级 || '无') : (docOld.level || '?');
        const levelPct = docNew ? parseInt(docNew.等级进度 || 0) : parseInt(docOld.Level_Percentage || 0);
        const energyRemain = docNew ? parseInt(docNew.能量余量 || 0) : 0;
        const cravingVal = docNew ? parseInt(docNew.渴求值 || 0) : parseInt(dpOld.estrus || 0);

        const rawDO = (docNew && docNew.欲望体) || dpOld.DO || {};
        const doList = [];
        Object.entries(rawDO).forEach(([name, ddata]) => {
            if (!ddata || typeof ddata !== 'object') return;
            doList.push({
                name: clean(name),
                value: clean(ddata.能力描述 !== undefined ? ddata.能力描述 : ddata.value),
                status: ddata.状态 || ddata.status || '休眠'
            });
        });

        const rawVarName = clean(u.姓名 !== undefined ? u.姓名 : u.name);
        const displayName = hostUserName || rawVarName;
        p.user = {
            name: displayName,
            varName: rawVarName,
            identity: clean(u.真实身份 !== undefined ? u.真实身份 : u.identity),
            fakeIdentity: clean(u.伪装身份 !== undefined ? u.伪装身份 : u.fake_identity),
            bodyState: clean(u.身体状态 !== undefined ? u.身体状态 : u.body_state),
            surroundings: clean(u.周围环境 !== undefined ? u.周围环境 : u.surroundings),
            psyche: clean(u.心理描写 !== undefined ? u.心理描写 : u.Psychological_description),
            inventory: u.物品栏 || u.Inventory || {},
            powerGrade: level,
            powerPercent: isNaN(levelPct) ? 0 : levelPct,
            cravingType: energyType,
            cravingVal: isNaN(cravingVal) ? 0 : cravingVal,
            doc: {
                status: hasDoc,
                dpState,
                type: energyType,
                level,
                energyRemain: isNaN(energyRemain) ? 0 : energyRemain,
                energy: docOld.energy || {},
                dp: dpOld.status !== undefined ? { status: dpOld.status, type: dpOld.type } : {},
                do_list: doList
            }
        };

        const combatRaw = data.战斗 || {};
        p.combat = {
            status: clean(combatRaw.状态 || '未交战'),
            attitude: clean(combatRaw.交战态度 || '稳重周全'),
            allies: combatRaw.我方队伍 || {},
            enemies: combatRaw.敌方队伍 || {}
        };

        const eco = data.经济 || {};
        p.economy = {
            gardenCoin: Number(eco.花园币) || 0,
            workPoints: Number(eco.工作积分) || 0,
            shadowCoin: Number(eco.影子金币) || 0
        };

        const t = data.任务 || data.tasks || {};
        Object.entries(t).forEach(([key, val]) => {
            if (!val || typeof val !== 'object') return;
            p.tasks.push({
                id: key,
                title: clean(val.title || key),
                brief: clean(val.简述 !== undefined ? val.简述 : val.brief),
                clue: clean(val.线索 !== undefined ? val.线索 : (val.clue || '')),
                deadline: val.期限 !== undefined ? val.期限 : val.deadline,
                reward: val.报酬 !== undefined ? val.报酬 : val.reward,
                status: clean(val.状态 !== undefined ? val.状态 : val.status),
                grade: val.难度 || val.grade || '无'
            });
        });

        const chars = data.角色 || data.characters || {};
        Object.entries(chars).forEach(([key, val]) => {
            if (!val || typeof val !== 'object') return;
            p.people.push({
                name: clean(key),
                mood: clean(val.心理),
                favorability: clean(val.好感度),
                situation: clean(val.动向),
                relationship: this.deriveRelation(clean(val.态度与关联), val.好感度)
            });
        });

        const phoneRaw = data.小手机 || {};
        p.recentLogs = Array.isArray(phoneRaw.近期动态) ? phoneRaw.近期动态.map(clean).filter(Boolean) : [];
        p.special = (data.特殊界面 && typeof data.特殊界面 === 'object') ? data.特殊界面 : null;
        return p;
    }
};
