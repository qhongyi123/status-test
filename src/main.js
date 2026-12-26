/* === 首屏即时主题预载（不等待 Mvu，0 延迟呈现对应主题背景色与初始化界面） === */
const WAITING_THEME_COPY = {
    sprout:  { icon: '🌱', title: '状态栏将在开始剧情后自动显示', sub: '静候新章启程' },
    diary:   { icon: '🎀', title: '手账本已备好，开始剧情后就会自动记录啦', sub: '翻开第一页即可启程' },
    dream:   { icon: '✦',  title: '状态栏将在开始剧情后自动显示', sub: '静待故事展开' },
    minimal: { icon: '●',  title: '等待剧情开启，读取档案后自动显示', sub: '状态栏待命' },
};
function applyWaitingThemePresentation(themeId) {
    const t = WAITING_THEME_COPY[themeId] ? themeId : 'sprout';
    const copy = WAITING_THEME_COPY[t];
    const iconEl = document.getElementById('story-waiting-icon');
    const titleEl = document.getElementById('story-waiting-title');
    const subEl = document.getElementById('story-waiting-sub');
    if (iconEl) iconEl.textContent = copy.icon;
    if (titleEl) titleEl.textContent = copy.title;
    if (subEl) subEl.textContent = copy.sub;
}
(function preloadStatusTheme() {
    try {
        const raw = localStorage.getItem('gardenStatusSettings');
        const parsed = raw ? JSON.parse(raw) : null;
        const t = (parsed && parsed.theme && WAITING_THEME_COPY[parsed.theme]) ? parsed.theme : 'sprout';
        const card = document.getElementById('status-card-wrapper');
        if (document.body) document.body.setAttribute('data-theme', t);
        if (card) card.setAttribute('data-theme', t);
        applyWaitingThemePresentation(t);
    } catch {}
})();

/* === 状态栏主控制器（解耦版 · 顶部书签标签页 + 可扩展注册表） === */
const mvuInit = async () => {
    await waitGlobalInitialized('Mvu');

    const App = {
        state: {
            activeTab: 'status',
            hasVariableData: false,
            parsedData: {
                user: {},
                tasks: [],
                people: [],
                combat: { status: '未交战', allies: {}, enemies: {} },
                economy: { gardenCoin: 0, workPoints: 0, shadowCoin: 0 },
                special: null,
            },
            prevRenderData: {
                name: null, title: null, psyche: null,
                cravingType: null, power: null, powerPct: null, cravingVal: null,
                surroundings: null, inventory: null,
                tasks: null, people: null, bodyState: null, fakeId: null, docStatus: null,
                combat: null, special: null,
            },
            settings: {},
            uniqueId: 'default',
            db: null,
            currentAvatarUrl: null,
            throttleTimers: {},
            pendingDeleteItem: null,
            awaitingPollTimer: null,
            awaitingPollStartedAt: 0,
            hostNameWatcherTimer: null,
            lastHostUserName: '',
            overflowTabs: [],
            wheelOpen: false,
            tabResizeRaf: 0,
        },
        elements: {
            root: document.documentElement,
            body: document.body,
            statusCard: document.getElementById('status-card-wrapper'),
            tabsBar: document.getElementById('bookmark-tabs-bar'),
            tabWheel: document.getElementById('tab-wheel-overlay'),
            avatar: document.getElementById('avatar'),
            avatarPlaceholder: document.getElementById('avatar-placeholder'),
            text: {
                name: document.getElementById('char-name'),
                title: document.getElementById('char-title'),
                fakeId: document.getElementById('char-fake-id'),
                cravingLabel: document.getElementById('craving-label'),
                psyche: document.getElementById('psyche-bubble'),
                tagContainer: document.getElementById('identity-tags-container'),
            },
            containers: {
                surroundings: document.getElementById('surroundings-list'),
                inventory: document.getElementById('inventory-grid'),
                inventoryCurrency: document.getElementById('inventory-currency-bar'),
                inventoryAttrPopover: document.getElementById('inventory-attr-popover'),
                inventoryTitle: document.getElementById('inventory-title'),
                inventoryWrapper: document.getElementById('inventory-wrapper'),
                inventorySection: document.getElementById('inventory-section'),
                psycheSection: document.getElementById('psyche-section'),
                psycheTitle: document.getElementById('psyche-title'),
                surroundingsSection: document.getElementById('surroundings-section'),
                surroundingsTitle: document.getElementById('surroundings-title'),
                homeLogSection: document.getElementById('home-log-section'),
                homeLogTitle: document.getElementById('home-log-title'),
                homeLogWrapper: document.getElementById('home-log-wrapper'),
                statusPanel: document.getElementById('tab-panel-status'),
                headerBlock: document.querySelector('#tab-panel-status .header'),
                vitalsBlock: document.getElementById('vitals'),
                taskPanel: document.getElementById('task-panel'),
                peopleTabContent: document.getElementById('people-tab-content'),
                specialTabContent: document.getElementById('special-tab-content'),
                docTabContent: document.getElementById('doc-tab-content'),
            },
            rings: {
                power: document.getElementById('power-level-ring'),
                craving: document.getElementById('craving-ring'),
            },
            settings: {
                perfToggle: document.getElementById('perf-toggle'),
                sliders: {
                    width: document.getElementById('width-slider'),
                    spacing: document.getElementById('spacing-slider'),
                    fontSize: document.getElementById('font-size-slider'),
                    avatarSize: document.getElementById('avatar-size-slider'),
                    powerRingSize: document.getElementById('power-ring-size-slider'),
                    cravingRingSize: document.getElementById('craving-ring-size-slider'),
                    peoplePanelWidth: document.getElementById('people-panel-width-slider'),
                },
                values: {
                    width: document.getElementById('width-value'),
                    spacing: document.getElementById('spacing-value'),
                    fontSize: document.getElementById('font-size-value'),
                    avatarSize: document.getElementById('avatar-size-value'),
                    powerRingSize: document.getElementById('power-ring-size-value'),
                    cravingRingSize: document.getElementById('craving-ring-size-value'),
                    peoplePanelWidth: document.getElementById('people-panel-width-value'),
                },
                fontSelector: document.getElementById('font-selector'),
                buttons: {
                    toggleLayout: document.getElementById('toggle-layout-btn'),
                    reset: document.getElementById('reset-settings-btn'),
                },
                themeButtons: document.querySelectorAll('[data-theme-pick]'),
            },
            deleteConfirm: {
                panel: document.getElementById('delete-confirm-panel'),
                msgContent: document.getElementById('delete-msg-content'),
                btnConfirm: document.getElementById('confirm-delete-btn'),
                btnCancel: document.getElementById('cancel-delete-btn'),
            },
        },

        throttle(func, limit) {
            return (...args) => {
                if (!this.state.throttleTimers[func]) {
                    func.apply(this, args);
                    this.state.throttleTimers[func] = setTimeout(() => {
                        delete this.state.throttleTimers[func];
                    }, limit);
                }
            };
        },

        db: {
            DB_NAME: 'UISettingsDB',
            DB_VERSION: 1,
            AVATAR_STORE_NAME: 'avatars',
            async init() {
                if (App.state.db) return App.state.db;
                return new Promise((resolve, reject) => {
                    const request = indexedDB.open(this.DB_NAME, this.DB_VERSION);
                    request.onerror = () => reject('数据库错误');
                    request.onsuccess = event => { App.state.db = event.target.result; resolve(App.state.db); };
                    request.onupgradeneeded = event => {
                        const db = event.target.result;
                        if (!db.objectStoreNames.contains(this.AVATAR_STORE_NAME)) {
                            db.createObjectStore(this.AVATAR_STORE_NAME);
                        }
                    };
                });
            },
            async save(key, data) {
                const db = await this.init();
                return new Promise((resolve, reject) => {
                    const tx = db.transaction([this.AVATAR_STORE_NAME], 'readwrite');
                    tx.objectStore(this.AVATAR_STORE_NAME).put(data, key).onsuccess = resolve;
                    tx.onerror = e => reject(e.target.error);
                });
            },
            async load(key) {
                const db = await this.init();
                return new Promise((resolve, reject) => {
                    const req = db.transaction([this.AVATAR_STORE_NAME], 'readonly').objectStore(this.AVATAR_STORE_NAME).get(key);
                    req.onsuccess = () => resolve(req.result);
                    req.onerror = e => reject(e.target.error);
                });
            },
        },

        settings: {
            defaults: {
                theme: 'sprout',
                perfMode: true,
                width: 488,
                spacing: 1.5,
                fontSize: 16,
                font: "'Poppins', sans-serif",
                avatarSize: 60,
                powerRingSize: 100,
                cravingRingSize: 100,
                peoplePanelWidth: 650,
                layout: 'classic',
            },
            load() {
                try {
                    const saved = JSON.parse(localStorage.getItem('gardenStatusSettings') || 'null');
                    App.state.settings = Object.assign({}, this.defaults, saved || {});
                } catch {
                    App.state.settings = Object.assign({}, this.defaults);
                }
                this.syncControls();
                this.apply();
            },
            syncControls() {
                const s = App.state.settings;
                const { perfToggle, sliders, values, fontSelector } = App.elements.settings;
                if (perfToggle) perfToggle.checked = Boolean(s.perfMode);
                if (sliders.width) { sliders.width.value = s.width; values.width.textContent = s.width + 'px'; }
                if (sliders.spacing) { sliders.spacing.value = s.spacing; values.spacing.textContent = s.spacing + 'rem'; }
                if (sliders.fontSize) { sliders.fontSize.value = s.fontSize; values.fontSize.textContent = s.fontSize + 'px'; }
                if (sliders.avatarSize) { sliders.avatarSize.value = s.avatarSize; values.avatarSize.textContent = s.avatarSize + 'px'; }
                if (sliders.powerRingSize) { sliders.powerRingSize.value = s.powerRingSize; values.powerRingSize.textContent = s.powerRingSize + 'px'; }
                if (sliders.cravingRingSize) { sliders.cravingRingSize.value = s.cravingRingSize; values.cravingRingSize.textContent = s.cravingRingSize + 'px'; }
                if (sliders.peoplePanelWidth) { sliders.peoplePanelWidth.value = s.peoplePanelWidth; values.peoplePanelWidth.textContent = s.peoplePanelWidth + 'px'; }
                if (fontSelector) fontSelector.value = s.font;
                const themeBtns = App.elements.settings.themeButtons || [];
                themeBtns.forEach(btn => {
                    btn.classList.toggle('active', btn.getAttribute('data-theme-pick') === (s.theme || 'sprout'));
                });
            },
            setTheme(themeId) {
                App.state.settings.theme = themeId || 'sprout';
                localStorage.setItem('gardenStatusSettings', JSON.stringify(App.state.settings));
                this.syncControls();
                this.apply();
            },
            save() {
                const { perfToggle, sliders, fontSelector } = App.elements.settings;
                App.state.settings = {
                    ...App.state.settings,
                    perfMode: perfToggle ? perfToggle.checked : true,
                    width: sliders.width ? parseInt(sliders.width.value) : 488,
                    spacing: sliders.spacing ? parseFloat(sliders.spacing.value) : 1.5,
                    fontSize: sliders.fontSize ? parseInt(sliders.fontSize.value) : 16,
                    avatarSize: sliders.avatarSize ? parseInt(sliders.avatarSize.value) : 60,
                    powerRingSize: sliders.powerRingSize ? parseInt(sliders.powerRingSize.value) : 100,
                    cravingRingSize: sliders.cravingRingSize ? parseInt(sliders.cravingRingSize.value) : 100,
                    peoplePanelWidth: sliders.peoplePanelWidth ? parseInt(sliders.peoplePanelWidth.value) : 650,
                    font: fontSelector ? fontSelector.value : "'Poppins', sans-serif",
                };
                localStorage.setItem('gardenStatusSettings', JSON.stringify(App.state.settings));
                this.syncControls();
                this.apply();
            },
            apply() {
                const s = App.state.settings;
                const root = App.elements.root.style;
                root.setProperty('--card-max-width', s.width + 'px');
                root.setProperty('--section-gap', s.spacing + 'rem');
                root.setProperty('--base-font-size', s.fontSize + 'px');
                root.setProperty('--font-main', s.font);
                root.setProperty('--avatar-size', s.avatarSize + 'px');
                root.setProperty('--power-ring-size', s.powerRingSize + 'px');
                root.setProperty('--craving-ring-size', s.cravingRingSize + 'px');
                root.setProperty('--people-panel-max-width', s.peoplePanelWidth + 'px');
                App.elements.statusCard.classList.toggle('perf-mode', Boolean(s.perfMode));
                App.elements.statusCard.classList.toggle('compact-layout', s.layout === 'compact');
                const themeId = s.theme || 'sprout';
                App.elements.statusCard.setAttribute('data-theme', themeId);
                App.elements.body.setAttribute('data-theme', themeId);
                App.ui.applyThemePresentation(themeId);
                if (App.state.parsedData && App.state.activeTab && App.state.activeTab !== 'status' && App.state.activeTab !== 'settings') {
                    App.tabs.renderActiveTab();
                }
                App.tabs.scheduleLayout();
            },
            toggleLayout() {
                App.state.settings.layout = App.state.settings.layout === 'compact' ? 'classic' : 'compact';
                localStorage.setItem('gardenStatusSettings', JSON.stringify(App.state.settings));
                this.apply();
            },
            reset() {
                App.state.settings = Object.assign({}, this.defaults);
                localStorage.setItem('gardenStatusSettings', JSON.stringify(App.state.settings));
                this.syncControls();
                this.apply();
            },
        },

        tabs: {
            scheduleLayout() {
                if (App.state.tabResizeRaf) cancelAnimationFrame(App.state.tabResizeRaf);
                App.state.tabResizeRaf = requestAnimationFrame(() => {
                    App.state.tabResizeRaf = 0;
                    this.renderBar();
                });
            },

            closeWheel() {
                const ov = App.elements.tabWheel;
                App.state.wheelOpen = false;
                if (ov) {
                    ov.classList.remove('open');
                    ov.setAttribute('hidden', '');
                    ov.innerHTML = '';
                }
                const moreBtn = App.elements.tabsBar && App.elements.tabsBar.querySelector('.bookmark-tab-more');
                if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false');
            },

            openWheel(tabs) {
                const ov = App.elements.tabWheel;
                if (!ov || !tabs || !tabs.length) return;
                if (App.state.wheelOpen) {
                    this.closeWheel();
                    return;
                }
                App.state.wheelOpen = true;
                const cardW = (App.elements.statusCard && App.elements.statusCard.clientWidth) || 360;
                const wheelPx = cardW < 340 ? 176 : 196;
                const count = tabs.length;
                const cx = 100, cy = 100, R = 92, r = 34, rMid = (R + r) / 2;
                const toRad = (deg) => (deg * Math.PI) / 180;
                const pt = (rad, deg) => [
                    (cx + rad * Math.cos(toRad(deg))).toFixed(2),
                    (cy + rad * Math.sin(toRad(deg))).toFixed(2),
                ];

                const sectorsSvg = tabs.map((tab, idx) => {
                    const label = tab.getLabel ? tab.getLabel(App.state.parsedData) : tab.label;
                    const badge = tab.getBadge ? tab.getBadge(App.state.parsedData) : '';
                    const text = badge ? `${label} ${badge}` : label;
                    const showDot = tab.hasDot ? tab.hasDot(App.state.parsedData) : false;
                    const activeCls = App.state.activeTab === tab.id ? ' active' : '';

                    let d = '';
                    let tx = cx, ty = cy - rMid;
                    if (count === 1) {
                        d = `M ${cx} ${cy - R} A ${R} ${R} 0 1 1 ${cx} ${cy + R} A ${R} ${R} 0 1 1 ${cx} ${cy - R} `
                          + `M ${cx} ${cy - r} A ${r} ${r} 0 1 0 ${cx} ${cy + r} A ${r} ${r} 0 1 0 ${cx} ${cy - r} Z`;
                    } else {
                        const step = 360 / count;
                        const gapDeg = count <= 2 ? 2.6 : 2.2;
                        const baseStart = count === 2 ? -90 : (-90 - step / 2);
                        const a0 = baseStart + step * idx + gapDeg / 2;
                        const a1 = baseStart + step * (idx + 1) - gapDeg / 2;
                        const largeArc = (a1 - a0) > 180 ? 1 : 0;
                        const [ox0, oy0] = pt(R, a0);
                        const [ox1, oy1] = pt(R, a1);
                        const [ix1, iy1] = pt(r, a1);
                        const [ix0, iy0] = pt(r, a0);
                        d = `M ${ox0} ${oy0} A ${R} ${R} 0 ${largeArc} 1 ${ox1} ${oy1} L ${ix1} ${iy1} A ${r} ${r} 0 ${largeArc} 0 ${ix0} ${iy0} Z`;
                        const mid = (a0 + a1) / 2;
                        const [mx, my] = pt(rMid, mid);
                        tx = Number(mx);
                        ty = Number(my);
                    }

                    const dotSvg = showDot
                        ? `<circle class="wheel-sector-dot" cx="${(tx + Math.min(22, text.length * 6.5)).toFixed(1)}" cy="${(ty - 8).toFixed(1)}" r="3.4" />`
                        : '';

                    return `
                        <g class="wheel-sector${activeCls}" data-wheel-tab="${tab.id}" role="button" tabindex="0">
                            <path class="wheel-sector-bg" d="${d}" fill-rule="evenodd" />
                            <text class="wheel-sector-text" x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central">${text}</text>
                            ${dotSvg}
                        </g>
                    `;
                }).join('');

                ov.innerHTML = `
                    <div class="tab-wheel-stage" style="width:${wheelPx}px;height:${wheelPx}px">
                        <svg class="tab-wheel-svg" viewBox="0 0 200 200" width="${wheelPx}" height="${wheelPx}">
                            ${sectorsSvg}
                        </svg>
                        <button type="button" class="tab-wheel-hub" aria-label="关闭轮盘" title="关闭">×</button>
                    </div>
                `;
                ov.removeAttribute('hidden');
                requestAnimationFrame(() => ov.classList.add('open'));

                const moreBtn = App.elements.tabsBar && App.elements.tabsBar.querySelector('.bookmark-tab-more');
                if (moreBtn) moreBtn.setAttribute('aria-expanded', 'true');

                ov.onclick = (e) => {
                    if (e.target === ov) this.closeWheel();
                };
                const hub = ov.querySelector('.tab-wheel-hub');
                if (hub) hub.addEventListener('click', () => this.closeWheel());
                ov.querySelectorAll('[data-wheel-tab]').forEach(el => {
                    const pick = (e) => {
                        e.stopPropagation();
                        const id = el.getAttribute('data-wheel-tab');
                        this.closeWheel();
                        if (id) this.switchTo(id);
                    };
                    el.addEventListener('click', pick);
                    el.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); }
                    });
                });
            },

            renderBar() {
                const bar = App.elements.tabsBar;
                if (!bar) return;
                bar.innerHTML = '';

                const visibleTabs = TabRegistry.filter(t => !t.isVisible || t.isVisible(App.state.parsedData));
                if (!visibleTabs.some(t => t.id === App.state.activeTab)) {
                    App.state.activeTab = 'status';
                    TabRegistry.forEach(tab => {
                        const panel = document.getElementById(tab.panelId);
                        if (panel) panel.classList.toggle('active', tab.id === 'status');
                    });
                }

                const createBtn = (tab) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'bookmark-tab' + (App.state.activeTab === tab.id ? ' active' : '');
                    btn.setAttribute('data-tab-id', tab.id);
                    const label = tab.getLabel ? tab.getLabel(App.state.parsedData) : tab.label;
                    const badge = tab.getBadge ? tab.getBadge(App.state.parsedData) : '';
                    const showDot = tab.hasDot ? tab.hasDot(App.state.parsedData) : false;
                    btn.innerHTML = `<span>${label}</span>${badge ? `<span class="tab-count">${badge}</span>` : ''}${showDot ? '<span class="tab-red-dot" title="待处理"></span>' : ''}`;
                    btn.addEventListener('click', () => {
                        this.closeWheel();
                        App.tabs.switchTo(tab.id);
                    });
                    return btn;
                };

                // 第 1 步：全量渲染到栏内测量真实渲染宽度
                const leftTabs = visibleTabs.filter(t => !t.alignRight);
                const rightTabs = visibleTabs.filter(t => t.alignRight);
                const btnMap = new Map();
                const frag = document.createDocumentFragment();
                leftTabs.forEach(tab => { const b = createBtn(tab); btnMap.set(tab.id, b); frag.appendChild(b); });
                const spacer = document.createElement('div');
                spacer.className = 'bookmark-tabs-spacer';
                frag.appendChild(spacer);
                rightTabs.forEach(tab => { const b = createBtn(tab); btnMap.set(tab.id, b); frag.appendChild(b); });
                bar.appendChild(frag);

                const availW = bar.clientWidth;
                if (!availW || availW < 80) {
                    App.state.overflowTabs = [];
                    return;
                }

                const cs = getComputedStyle(bar);
                const gap = parseFloat(cs.columnGap || cs.gap) || 4;
                const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
                const innerW = Math.max(0, availW - padX);

                const widths = new Map();
                visibleTabs.forEach(t => {
                    const el = btnMap.get(t.id);
                    widths.set(t.id, el ? Math.ceil(el.getBoundingClientRect().width) : 44);
                });

                const totalAll = visibleTabs.reduce((s, t) => s + (widths.get(t.id) || 0), 0)
                    + gap * visibleTabs.length + 6;

                if (totalAll <= innerW) {
                    App.state.overflowTabs = [];
                    if (App.state.wheelOpen) this.closeWheel();
                    return;
                }

                // 第 2 步：宽度不足时，钉死「状态」(左) 与「设置」(右)，将超出的中间标签全部收入「···」轮盘
                const statusTab = visibleTabs.find(t => t.id === 'status');
                const settingsTab = visibleTabs.find(t => t.id === 'settings');
                const middleTabs = visibleTabs.filter(t => t !== statusTab && t !== settingsTab);

                const moreBtn = document.createElement('button');
                moreBtn.type = 'button';
                moreBtn.className = 'bookmark-tab bookmark-tab-more';
                moreBtn.setAttribute('aria-haspopup', 'dialog');
                moreBtn.setAttribute('aria-expanded', App.state.wheelOpen ? 'true' : 'false');
                moreBtn.title = '打开更多页面轮盘';
                moreBtn.innerHTML = '<span class="more-dots">···</span>';
                bar.appendChild(moreBtn);
                const moreW = Math.ceil(moreBtn.getBoundingClientRect().width) || 38;

                let used = (statusTab ? (widths.get(statusTab.id) || 44) : 0)
                    + (settingsTab ? (widths.get(settingsTab.id) || 44) : 0)
                    + moreW
                    + gap * 3 + 8;

                const kept = [];
                const overflow = [];
                for (const tab of middleTabs) {
                    const w = widths.get(tab.id) || 44;
                    if (overflow.length === 0 && used + w + gap <= innerW) {
                        kept.push(tab);
                        used += w + gap;
                    } else {
                        overflow.push(tab);
                    }
                }

                // 防呆：如果刚好全部放得下就不显 ···
                if (overflow.length === 0) {
                    moreBtn.remove();
                    App.state.overflowTabs = [];
                    if (App.state.wheelOpen) this.closeWheel();
                    return;
                }

                App.state.overflowTabs = overflow;
                const overflowHasActive = overflow.some(t => t.id === App.state.activeTab);
                const overflowHasDot = overflow.some(t => t.hasDot && t.hasDot(App.state.parsedData));
                moreBtn.classList.toggle('active', overflowHasActive);
                moreBtn.innerHTML = `<span class="more-dots">···</span>${overflowHasDot ? '<span class="tab-red-dot" title="有待处理项"></span>' : ''}`;
                moreBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.openWheel(App.state.overflowTabs);
                });

                bar.innerHTML = '';
                const compactFrag = document.createDocumentFragment();
                if (statusTab) compactFrag.appendChild(btnMap.get(statusTab.id));
                kept.forEach(tab => compactFrag.appendChild(btnMap.get(tab.id)));
                compactFrag.appendChild(moreBtn);
                const sp2 = document.createElement('div');
                sp2.className = 'bookmark-tabs-spacer';
                compactFrag.appendChild(sp2);
                if (settingsTab) compactFrag.appendChild(btnMap.get(settingsTab.id));
                bar.appendChild(compactFrag);
            },

            switchTo(tabId) {
                App.ui.hideInventoryPopover();
                this.closeWheel();
                App.state.activeTab = tabId;
                TabRegistry.forEach(tab => {
                    const panel = document.getElementById(tab.panelId);
                    if (panel) panel.classList.toggle('active', tab.id === tabId);
                });
                this.renderBar();
                this.renderActiveTab();
            },

            renderActiveTab() {
                const tab = TabRegistry.find(t => t.id === App.state.activeTab);
                if (!tab || !tab.render) return;
                const target = document.getElementById(tab.panelId);
                if (!target) return;
                const inner = target.querySelector('[data-tab-mount]') || target;
                tab.render(inner, App.state.parsedData, {
                    themeId: App.state.settings.theme || 'sprout',
                    onToggleHomeLog: () => {
                        LogTab.renderHomeSection(App.elements.containers.homeLogSection, App.state.parsedData);
                    },
                });
            },
        },

        ui: {
            applyThemePresentation(themeId) {
                const isDiary = themeId === 'diary';
                const isDream = themeId === 'dream';
                const isMinimal = themeId === 'minimal';
                const c = App.elements.containers;
                const rings = App.elements.rings;

                // 1. 同步初始化等待界面文案；少女手账保留原版话语，其余主题统一标准中文
                applyWaitingThemePresentation(themeId);
                if (App.elements.avatarPlaceholder) {
                    App.elements.avatarPlaceholder.innerHTML = isDiary ? '上传<br>照片' : '更换头像';
                }
                if (c.psycheTitle) c.psycheTitle.textContent = isDiary ? '✨ 今日心情' : '🧠 心理活动';
                if (c.homeLogTitle) c.homeLogTitle.textContent = isDiary ? '📖 手账记录' : '📝 日志';
                if (c.inventoryTitle) c.inventoryTitle.textContent = isDiary ? '👜 小背包' : '🎒 物品栏';
                if (c.surroundingsTitle) c.surroundingsTitle.textContent = isDiary ? '🌸 身边的人' : '📡 周围';
                if (App.state.hasVariableData && c.taskPanel) App.ui.renderTaskPanel();

                // 2. 先还原全部节点到标准位置，确保四种主题任意互切 100% 无损
                const panel = c.statusPanel;
                if (panel && c.headerBlock && c.vitalsBlock && c.psycheSection && c.homeLogSection && c.inventorySection && c.surroundingsSection && c.taskPanel) {
                    if (rings.power && rings.power.parentElement !== c.vitalsBlock) c.vitalsBlock.appendChild(rings.power);
                    if (rings.craving && rings.craving.parentElement !== c.vitalsBlock) c.vitalsBlock.appendChild(rings.craving);

                    [c.headerBlock, c.vitalsBlock, c.psycheSection, c.homeLogSection, c.inventorySection, c.surroundingsSection, c.taskPanel].forEach(el => panel.appendChild(el));
                    panel.querySelectorAll('.minimal-col-left, .minimal-col-right, .dream-astrolabe, .dream-whisper, .dream-bento').forEach(el => el.remove());

                    if (isMinimal) {
                        // 简约专属双排结构：左栏（头像框 -> 物品栏 -> 日志 -> 心理活动），右栏（状态环 -> 周围 -> 任务）
                        const leftCol = document.createElement('div');
                        leftCol.className = 'minimal-col-left';
                        const rightCol = document.createElement('div');
                        rightCol.className = 'minimal-col-right';
                        [c.headerBlock, c.inventorySection, c.homeLogSection, c.psycheSection].forEach(el => leftCol.appendChild(el));
                        [c.vitalsBlock, c.surroundingsSection, c.taskPanel].forEach(el => rightCol.appendChild(el));
                        panel.appendChild(leftCol);
                        panel.appendChild(rightCol);
                    } else if (isDream) {
                        // 梦幻专属「星盘观星仪」三区结构：
                        // 区1：天穹三环星盘（左星环：引欲等级 | 中枢星轮：头像与身份 | 右星环：渴求度）
                        const astrolabe = document.createElement('div');
                        astrolabe.className = 'dream-astrolabe';
                        const orbitDeco = document.createElement('div');
                        orbitDeco.className = 'dream-orbit-deco';
                        orbitDeco.setAttribute('aria-hidden', 'true');
                        const leftOrb = document.createElement('div');
                        leftOrb.className = 'dream-orb-slot is-left';
                        const centerOrb = document.createElement('div');
                        centerOrb.className = 'dream-orb-center';
                        const rightOrb = document.createElement('div');
                        rightOrb.className = 'dream-orb-slot is-right';
                        if (rings.power) leftOrb.appendChild(rings.power);
                        centerOrb.appendChild(c.headerBlock);
                        if (rings.craving) rightOrb.appendChild(rings.craving);
                        astrolabe.appendChild(orbitDeco);
                        astrolabe.appendChild(leftOrb);
                        astrolabe.appendChild(centerOrb);
                        astrolabe.appendChild(rightOrb);

                        // 区2：月光星语帷幕（无框流光心境条）
                        const whisper = document.createElement('div');
                        whisper.className = 'dream-whisper';
                        whisper.appendChild(c.psycheSection);

                        // 区3：星图双翼魔典（左主翼：星夜委托卷 | 右辅翼：星域感知 + 星穹行囊 + 星轨纪事）
                        const bento = document.createElement('div');
                        bento.className = 'dream-bento';
                        const bentoMain = document.createElement('div');
                        bentoMain.className = 'dream-bento-main';
                        const bentoSide = document.createElement('div');
                        bentoSide.className = 'dream-bento-side';
                        bentoMain.appendChild(c.taskPanel);
                        bentoSide.appendChild(c.surroundingsSection);
                        bentoSide.appendChild(c.inventorySection);
                        bentoSide.appendChild(c.homeLogSection);
                        bento.appendChild(bentoMain);
                        bento.appendChild(bentoSide);

                        panel.appendChild(astrolabe);
                        panel.appendChild(whisper);
                        panel.appendChild(bento);
                    }
                }

                // 3. 主题切换后立即刷新依赖文案的动态区块
                if (App.state.hasVariableData) {
                    this.renderInventory(c.inventory, App.state.parsedData.user.inventory);
                    this.renderTaskPanel();
                    App.tabs.renderActiveTab();
                }
            },

            updateAvatar(file) {
                const { avatar, avatarPlaceholder } = App.elements;
                if (App.state.currentAvatarUrl) {
                    URL.revokeObjectURL(App.state.currentAvatarUrl);
                    App.state.currentAvatarUrl = null;
                }
                if (file) {
                    const url = URL.createObjectURL(file);
                    App.state.currentAvatarUrl = url;
                    avatar.style.backgroundImage = `url(${url})`;
                    avatar.style.backgroundSize = 'cover';
                    avatar.style.backgroundPosition = 'center';
                    avatarPlaceholder.style.opacity = '0';
                } else {
                    avatar.style.backgroundImage = '';
                    avatarPlaceholder.style.opacity = '1';
                }
            },

            setRingProgress(ringEl, percent, gradeText) {
                if (!ringEl) return;
                const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
                const circle = ringEl.querySelector('.progress-ring__bar');
                if (circle) {
                    const r = circle.r.baseVal.value;
                    const circumference = 2 * Math.PI * r;
                    circle.style.strokeDasharray = `${circumference} ${circumference}`;
                    circle.style.strokeDashoffset = `${circumference - (clamped / 100) * circumference}`;
                }
                const gradeEl = ringEl.querySelector('.grade');
                if (gradeEl && gradeText !== null) gradeEl.textContent = gradeText || '?';
                const pctEl = ringEl.querySelector('.percent');
                if (pctEl) pctEl.textContent = `${Math.round(clamped)}%`;
            },

            renderBodyState(statesStr) {
                const container = App.elements.text.tagContainer;
                container.querySelectorAll('.body-state-tag').forEach(el => el.remove());
                if (!statesStr) return;
                const frag = document.createDocumentFragment();
                String(statesStr).split(/[、,，]/).map(s => s.trim()).filter(Boolean).forEach(s => {
                    const tag = document.createElement('div');
                    tag.className = 'body-state-tag';
                    tag.textContent = s;
                    frag.appendChild(tag);
                });
                container.appendChild(frag);
            },

            renderSurroundings(container, tagsStr) {
                if (!container) return;
                container.innerHTML = '';
                if (!tagsStr || tagsStr === '未知') return;
                const fragment = document.createDocumentFragment();
                String(tagsStr).split(/[,，、]/).forEach(tag => {
                    const clean = tag.trim();
                    if (!clean) return;
                    const span = document.createElement('span');
                    span.className = 'person-tag';
                    span.textContent = clean;
                    fragment.appendChild(span);
                });
                container.appendChild(fragment);
            },

            renderInventoryCurrency(container, economy) {
                if (!container) return;
                const eco = economy || {};
                const gardenCoin = Number(eco.gardenCoin || 0).toLocaleString('zh-CN');
                const shadowCoin = Number(eco.shadowCoin || 0).toLocaleString('zh-CN');
                container.innerHTML = `
                    <div class="currency-chip garden">
                        <span class="currency-icon">🌸</span>
                        <span class="currency-label">花园币</span>
                        <span class="currency-val">${gardenCoin}</span>
                    </div>
                    <div class="currency-chip shadow">
                        <span class="currency-icon">🪙</span>
                        <span class="currency-label">影子金币</span>
                        <span class="currency-val">${shadowCoin}</span>
                    </div>
                `;
            },

            showInventoryPopover(anchorEl, name, qty, info) {
                const pop = App.elements.containers.inventoryAttrPopover;
                const card = App.elements.statusCard;
                if (!pop || !card || !anchorEl) return;

                const descHTML = info
                    ? `<div class="inventory-attr-desc">${info}</div>`
                    : `<div class="inventory-attr-desc" style="opacity:.65">暂无详细说明</div>`;

                pop.innerHTML = `
                    <div class="inventory-attr-head">
                        <span class="inventory-attr-name">${name}</span>
                        <span class="inventory-attr-qty">数量 ×${qty}</span>
                    </div>
                    ${descHTML}
                    <div class="inventory-attr-arrow"></div>
                `;
                pop.classList.remove('below');
                pop.style.left = '0px';
                pop.style.top = '0px';
                pop.classList.add('visible');

                const cardRect = card.getBoundingClientRect();
                const anchorRect = anchorEl.getBoundingClientRect();
                const popRect = pop.getBoundingClientRect();
                const pad = 10;

                const anchorCenterX = (anchorRect.left - cardRect.left) + anchorRect.width / 2;
                let left = anchorCenterX - popRect.width / 2;
                left = Math.max(pad, Math.min(cardRect.width - popRect.width - pad, left));

                let top = (anchorRect.top - cardRect.top) - popRect.height - 10;
                if (top < 8) {
                    top = (anchorRect.bottom - cardRect.top) + 10;
                    pop.classList.add('below');
                }

                pop.style.left = `${Math.round(left)}px`;
                pop.style.top = `${Math.round(top)}px`;

                const arrow = pop.querySelector('.inventory-attr-arrow');
                if (arrow) {
                    const arrowX = Math.max(14, Math.min(popRect.width - 14, anchorCenterX - left));
                    arrow.style.left = `${Math.round(arrowX)}px`;
                }
            },

            hideInventoryPopover() {
                const pop = App.elements.containers.inventoryAttrPopover;
                if (pop) pop.classList.remove('visible');
                App.state.activePopoverKey = null;
            },

            renderInventory(container, inventoryData) {
                if (!container) return;
                this.hideInventoryPopover();
                container.innerHTML = '';
                const entries = Object.entries(inventoryData || {}).filter(([k]) => Boolean(k));
                if (entries.length === 0) {
                    const isDiary = (App.state.settings && App.state.settings.theme) === 'diary';
                    container.innerHTML = isDiary
                        ? '<div style="color:var(--color-text-light);font-size:0.88rem;grid-column:1/-1;width:100%;text-align:center;font-family:\'Ma Shan Zheng\',cursive;">背包空空如也呢...</div>'
                        : '<div style="color:var(--color-text-light);font-size:0.8rem;grid-column:1/-1;width:100%;text-align:center;">暂无物品</div>';
                    return;
                }
                const fragment = document.createDocumentFragment();
                entries.forEach(([name, itemData]) => {
                    const qty = (itemData && typeof itemData === 'object') ? (itemData.数量 ?? itemData.quantity ?? 1) : itemData;
                    const info = String((itemData && typeof itemData === 'object') ? (itemData.信息 ?? itemData.description ?? '') : '');
                    const item = document.createElement('div');
                    item.className = 'inventory-item';
                    item.dataset.key = name;
                    item.innerHTML = `
                        <div class="inventory-name">${name}</div>
                        <div class="inventory-delete-btn" title="丢弃">✕</div>
                    `;
                    item.querySelector('.inventory-delete-btn').addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.hideInventoryPopover();
                        App.actions.deleteInventoryItem(name);
                    });
                    item.addEventListener('mouseenter', () => {
                        App.state.activePopoverKey = name;
                        this.showInventoryPopover(item, name, qty, info);
                    });
                    item.addEventListener('mouseleave', () => {
                        if (App.state.activePopoverKey === name) this.hideInventoryPopover();
                    });
                    item.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (App.state.activePopoverKey === name) {
                            this.hideInventoryPopover();
                        } else {
                            App.state.activePopoverKey = name;
                            this.showInventoryPopover(item, name, qty, info);
                        }
                    });
                    fragment.appendChild(item);
                });
                container.appendChild(fragment);
            },

            renderTaskPanel() {
                const { taskPanel } = App.elements.containers;
                taskPanel.innerHTML = '';
                const tasks = App.state.parsedData.tasks || [];
                const isDiary = (App.state.settings && App.state.settings.theme) === 'diary';
                if (tasks.length === 0) {
                    const headerText = isDiary ? '任务手账' : '任务档案';
                    const emptyText = isDiary ? '今天可以休息啦！🌸' : '当前无任务';
                    taskPanel.innerHTML = `<div class="task-container"><div class="task-header">${headerText}</div><div id="no-task-message">${emptyText}</div></div>`;
                    return;
                }
                const key = `trackedTask_${App.state.uniqueId}`;
                let trackedId = localStorage.getItem(key);
                if (!trackedId || !tasks.some(t => t.id === trackedId)) trackedId = tasks[0].id;
                const container = document.createElement('div');
                container.className = 'task-container';
                const headerInner = isDiary ? '<span>✨ 任务手账 ✨</span>' : '<span>任务档案</span>';
                container.innerHTML = `<div class="task-header">${headerInner}</div><div class="task-list"></div><div id="task-details-container"></div>`;
                const taskList = container.querySelector('.task-list');
                tasks.forEach(t => {
                    const label = document.createElement('label');
                    label.className = 'task-item-summary';
                    const titleDisplay = t.grade && t.grade !== '无' ? `[${t.grade}] ${t.title}` : t.title;
                    const statusBadge = t.status ? `<span class="task-status-badge ${t.status.includes('进行') ? 'active-task-badge' : ''}">${t.status}</span>` : '';
                    label.innerHTML = `
                        <input type="radio" name="tracked-task" value="${t.id}" ${t.id === trackedId ? 'checked' : ''}>
                        <div class="task-item-info">
                            <div class="task-item-title">${titleDisplay} ${statusBadge}</div>
                            <div class="task-item-meta">期限: ${t.deadline || '无'}</div>
                        </div>
                    `;
                    taskList.appendChild(label);
                });
                taskPanel.appendChild(container);
                if (trackedId) this.renderTaskDetails(container.querySelector('#task-details-container'), trackedId);
            },

            renderTaskDetails(container, taskId) {
                const task = App.state.parsedData.tasks.find(t => t.id === taskId);
                if (!task || !container) return;
                const detailsContent = document.createElement('div');
                detailsContent.id = 'task-details-content';
                detailsContent.className = 'active';
                let gradeClass = 'grade-c';
                if (task.grade) {
                    const g = task.grade.toLowerCase().replace('级', '');
                    if (['a', 'b', 's'].includes(g)) gradeClass = `grade-${g}`;
                }

                // 解析简述开头的 [当前阶段/总阶段]，生成 ○───○───○ 阶段条并从正文剥离前缀
                const rawBrief = String(task.brief || '');
                const stageMatch = rawBrief.match(/^\s*\[(\d+)\s*\/\s*(\d+)\]\s*/);
                let stageBarHTML = '';
                let cleanBrief = rawBrief;
                if (stageMatch) {
                    const current = parseInt(stageMatch[1], 10);
                    const total = parseInt(stageMatch[2], 10);
                    cleanBrief = rawBrief.slice(stageMatch[0].length);
                    if (total >= 2 && total <= 10) {
                        const nodes = [];
                        for (let i = 1; i <= total; i++) {
                            const stateCls = i < current ? 'done' : (i === current ? 'current' : 'todo');
                            nodes.push(`<div class="stage-node ${stateCls}" title="阶段 ${i}"></div>`);
                            if (i < total) {
                                const lineCls = i < current ? 'done' : 'todo';
                                nodes.push(`<div class="stage-line ${lineCls}"></div>`);
                            }
                        }
                        stageBarHTML = `
                            <div class="task-stage-wrap">
                                <div class="task-stage-track">${nodes.join('')}</div>
                            </div>
                        `;
                    }
                }

                const themeId = (App.state.settings && App.state.settings.theme) || 'sprout';
                const gradeText = task.grade || '无';
                const rewardText = task.reward || '无';
                const briefText = cleanBrief || '无详细描述';
                const hasClue = Boolean(task.clue && String(task.clue).trim());
                const clueBtnHTML = hasClue
                    ? `<button type="button" class="task-clue-btn" aria-expanded="false" title="查看线索" aria-label="查看线索">🔍</button>`
                    : '';
                const clueDrawerHTML = hasClue
                    ? `<div class="task-clue-drawer" hidden><div class="task-clue-box"><span class="task-clue-label">线索：</span>${task.clue}</div></div>`
                    : '';

                if (themeId === 'diary') {
                    // 少女手账：整张粉色多横线手账纸（去内部嵌套框，左上角「任务简报」，右上角标等级，右下角放大镜线索钮）
                    detailsContent.innerHTML = `
                        <div class="td-diary ${hasClue ? 'has-clue' : ''}">
                            <div class="td-diary-header">
                                <span class="td-diary-title">任务简报</span>
                                <span class="td-diary-grade ${gradeClass}">💖 等级 · <em class="td-grade-letter">${gradeText}</em></span>
                            </div>
                            ${stageBarHTML}
                            <p class="task-description td-diary-lines">${briefText}</p>
                            <div class="td-diary-reward">
                                <span class="td-diary-reward-head">🎁 奖励</span>
                                <div class="td-diary-reward-body">${rewardText}</div>
                            </div>
                            ${clueDrawerHTML}
                            ${clueBtnHTML}
                        </div>
                    `;
                } else if (themeId === 'dream') {
                    // 梦幻：无框星夜流光卷轴 + 右下角放大镜线索钮
                    detailsContent.innerHTML = `
                        <div class="td-dream ${hasClue ? 'has-clue' : ''}">
                            <div class="td-dream-crest">
                                <span class="td-dream-line"></span>
                                <span class="td-dream-gem ${gradeClass}">✦ 推荐等级 · <em class="td-grade-letter">${gradeText}</em> ✦</span>
                                <span class="td-dream-line"></span>
                            </div>
                            ${stageBarHTML}
                            <div class="td-dream-section">
                                <div class="td-dream-label">任务简报</div>
                                <p class="task-description td-dream-brief">${briefText}</p>
                            </div>
                            <div class="td-dream-reward">
                                <div class="td-dream-reward-head">✦ 奖励</div>
                                <div class="td-dream-reward-body">${rewardText}</div>
                            </div>
                            ${clueDrawerHTML}
                            ${clueBtnHTML}
                        </div>
                    `;
                } else if (themeId === 'minimal') {
                    // 简约：零嵌套极简档案树 + 右下角放大镜线索钮
                    detailsContent.innerHTML = `
                        <div class="td-minimal ${hasClue ? 'has-clue' : ''}">
                            <div class="td-min-bar">
                                <span class="td-min-tag">档案详情</span>
                                <span class="td-min-grade ${gradeClass}">[ 等级：<em class="td-grade-letter">${gradeText}</em> ]</span>
                            </div>
                            ${stageBarHTML}
                            <div class="td-min-tree">
                                <div class="td-min-node is-brief">
                                    <div class="td-min-k">简报</div>
                                    <div class="td-min-v">${briefText}</div>
                                </div>
                                <div class="td-min-node is-reward">
                                    <div class="td-min-k">奖励</div>
                                    <div class="td-min-v is-gold">${rewardText}</div>
                                </div>
                            </div>
                            ${clueDrawerHTML}
                            ${clueBtnHTML}
                        </div>
                    `;
                } else {
                    // 嫩芽：无外框清爽顶行（去绿框与等级框）+ 简报正文 + 虚线酬劳区 + 右下角放大镜线索钮
                    detailsContent.innerHTML = `
                        <div class="td-sprout ${hasClue ? 'has-clue' : ''}">
                            <div class="td-sprout-head">
                                <span class="td-sprout-tag">🌿 任务简报</span>
                                <span class="td-sprout-grade ${gradeClass}">推荐等级 · <em class="td-grade-letter">${gradeText}</em></span>
                            </div>
                            ${stageBarHTML}
                            <p class="task-description td-sprout-brief">${briefText}</p>
                            <div class="td-sprout-reward">
                                <div class="td-sprout-reward-k">🎁 奖励</div>
                                <div class="td-sprout-reward-v">${rewardText}</div>
                            </div>
                            ${clueDrawerHTML}
                            ${clueBtnHTML}
                        </div>
                    `;
                }

                const clueBtn = detailsContent.querySelector('.task-clue-btn');
                const clueDrawer = detailsContent.querySelector('.task-clue-drawer');
                if (clueBtn && clueDrawer) {
                    clueBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const open = clueDrawer.hasAttribute('hidden');
                        if (open) {
                            clueDrawer.removeAttribute('hidden');
                            clueBtn.classList.add('active');
                            clueBtn.setAttribute('aria-expanded', 'true');
                            clueBtn.title = '收起线索';
                        } else {
                            clueDrawer.setAttribute('hidden', '');
                            clueBtn.classList.remove('active');
                            clueBtn.setAttribute('aria-expanded', 'false');
                            clueBtn.title = '查看线索';
                        }
                    });
                }

                container.innerHTML = '';
                container.appendChild(detailsContent);
            },

            renderCombatBanner(container, combat) {
                if (!container) return;
                const status = combat && combat.status ? combat.status : '未交战';
                if (status !== '即将交战') {
                    container.style.display = 'none';
                    container.innerHTML = '';
                    return;
                }
                const allies = Object.entries((combat && combat.allies) || {});
                const enemies = Object.entries((combat && combat.enemies) || {});
                const renderChips = (entries, cls) => entries.length
                    ? entries.map(([n, lv]) => `<span class="combat-chip ${cls}">${n}<span class="combat-grade">${lv || '无'}</span></span>`).join('')
                    : '<span style="color:#888;font-size:0.75rem">暂无</span>';
                container.innerHTML = `
                    <div class="combat-banner-head"><span>⚔️ 战斗状态：${status}</span></div>
                    <div class="combat-teams">
                        <div class="combat-team-row"><span class="combat-team-lbl is-ally">我方</span>${renderChips(allies, 'is-ally')}</div>
                        <div class="combat-team-row"><span class="combat-team-lbl is-enemy">敌方</span>${renderChips(enemies, 'is-enemy')}</div>
                    </div>
                `;
                container.style.display = 'block';
            },

            renderDocPanel() {
                const { docContent } = App.elements.containers;
                const doc = App.state.parsedData.user.doc || {};
                if (!doc.status) {
                    docContent.innerHTML = `<div class="doc-empty-msg">⚠️ 尚未引欲 | ACCESS DENIED</div>`;
                    return;
                }
                const doListHTML = (doc.do_list || []).map(e => {
                    const isAwake = e.status === '唤醒' || e.status === 'awake';
                    return `
                        <div class="do-card">
                            <div class="do-head"><div class="do-name">${e.name}</div><div class="do-power">${isAwake ? '⚡ 唤醒' : '💤 休眠'}</div></div>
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
                docContent.innerHTML = `
                    <div class="chaos-container">
                        <div class="chaos-header"><h2>DOC PROTOCOL</h2><div class="chaos-badge"><span>${doc.type || '未知'}引欲人 [ Lv.${doc.level || '?'} ]</span></div></div>
                        <div class="chaos-block c-energy"><span class="c-label">ENERGY: ${(doc.energy && doc.energy.type) || doc.type || 'N/A'}</span><span class="c-value">${energyText}</span></div>
                        <div class="chaos-block c-dp"><span class="c-label">DP CORE: ${dpTypeText}${dpStateText}</span><span class="c-value">欲宫内已寄存 ${(doc.do_list || []).length} 个欲望体</span></div>
                        <div class="c-list"><span class="c-label" style="padding-left:10px">/// DO_MODULES</span>${doListHTML || '<span style="padding-left:10px;color:#aaa">NO MODULES DETECTED</span>'}</div>
                    </div>
                `;
            },

            updateAll() {
                requestAnimationFrame(() => {
                    const { text, rings, containers, statusCard } = App.elements;
                    const d = App.state.parsedData;
                    const prev = App.state.prevRenderData;

                    statusCard.classList.toggle('is-awaiting-story', !App.state.hasVariableData);
                    if (!App.state.hasVariableData) return;

                    if (d.user.name !== prev.name) { text.name.textContent = d.user.name || '未知'; prev.name = d.user.name; }
                    if (d.user.identity !== prev.title) { text.title.textContent = d.user.identity || '无身份'; prev.title = d.user.identity; }
                    if (d.user.fakeIdentity !== prev.fakeId) {
                        const showFake = d.user.fakeIdentity && d.user.fakeIdentity !== '无' && d.user.fakeIdentity !== '未知';
                        text.fakeId.textContent = showFake ? `伪装: ${d.user.fakeIdentity}` : '';
                        text.fakeId.style.display = showFake ? '' : 'none';
                        prev.fakeId = d.user.fakeIdentity;
                    }
                    if (d.user.bodyState !== prev.bodyState) {
                        this.renderBodyState(d.user.bodyState);
                        prev.bodyState = d.user.bodyState;
                    }
                    if (d.user.psyche !== prev.psyche) { text.psyche.textContent = d.user.psyche || '...'; prev.psyche = d.user.psyche; }

                    if (d.user.doc.status !== prev.docStatus) {
                        const hasDoc = d.user.doc.status;
                        rings.power.style.display = hasDoc ? '' : 'none';
                        rings.craving.style.display = hasDoc ? '' : 'none';
                        prev.docStatus = hasDoc;
                        App.tabs.renderBar();
                    }

                    const ringChanged = (d.user.powerGrade !== prev.power) || (d.user.powerPercent !== prev.powerPct) || (d.user.cravingVal !== prev.cravingVal) || (d.user.cravingType !== prev.cravingType);
                    if (ringChanged) {
                        const ct = String(d.user.cravingType || '');
                        if (ct === 'ET' || ct.includes('以太')) text.cravingLabel.textContent = 'LSP渴求';
                        else if (ct === 'LSP') text.cravingLabel.textContent = '以太渴求';
                        else text.cravingLabel.textContent = '渴求度';
                        this.setRingProgress(rings.power, d.user.powerPercent || 0, d.user.powerGrade);
                        this.setRingProgress(rings.craving, d.user.cravingVal || 0, null);
                        const cravingTier = CravingTab.getTier(d.user.cravingVal || 0).key;
                        statusCard.setAttribute('data-craving-tier', String(cravingTier));
                        prev.power = d.user.powerGrade; prev.powerPct = d.user.powerPercent;
                        prev.cravingVal = d.user.cravingVal; prev.cravingType = d.user.cravingType;
                        App.tabs.renderBar();
                    }

                    const combatJson = JSON.stringify(d.combat);
                    if (combatJson !== prev.combat) {
                        prev.combat = combatJson;
                        App.tabs.renderBar();
                    }
                    if (d.user.surroundings !== prev.surroundings) {
                        this.renderSurroundings(containers.surroundings, d.user.surroundings);
                        prev.surroundings = d.user.surroundings;
                    }
                    const invJson = JSON.stringify(d.user.inventory);
                    if (invJson !== prev.inventory) {
                        this.renderInventory(containers.inventory, d.user.inventory);
                        prev.inventory = invJson;
                    }
                    const ecoJson = JSON.stringify(d.economy || {});
                    if (ecoJson !== prev.economy) {
                        this.renderInventoryCurrency(containers.inventoryCurrency, d.economy);
                        prev.economy = ecoJson;
                    }
                    const specialJson = JSON.stringify(d.special || null);
                    if (specialJson !== prev.special) {
                        prev.special = specialJson;
                        App.tabs.renderBar();
                    }
                    const taskJson = JSON.stringify(d.tasks);
                    if (taskJson !== prev.tasks) {
                        this.renderTaskPanel();
                        prev.tasks = taskJson;
                    }
                    const peopleJson = JSON.stringify(d.people);
                    if (peopleJson !== prev.people) {
                        prev.people = peopleJson;
                        App.tabs.renderBar();
                    }
                    LogTab.renderHomeSection(containers.homeLogSection, d);
                    App.tabs.renderBar();
                    App.tabs.renderActiveTab();
                });
            },
        },

        actions: {
            deleteInventoryItem(itemName) {
                App.state.pendingDeleteItem = itemName;
                App.elements.deleteConfirm.msgContent.textContent = `确定要丢弃 [ ${itemName} ] 吗？\n删除操作不可撤销...`;
                App.elements.deleteConfirm.panel.classList.add('active');
            },
            async confirmDelete() {
                const itemName = App.state.pendingDeleteItem;
                if (!itemName) return;
                try {
                    await DataStore.mutateStatData(sd => {
                        if (sd.主角 && sd.主角.物品栏) delete sd.主角.物品栏[itemName];
                        if (sd.user && sd.user.Inventory) delete sd.user.Inventory[itemName];
                        DataStore.appendLog(sd, `丢弃了物品「${itemName}」。`);
                    });
                } catch {
                    DataStore.toast('error', '删除失败，请检查 MvuZod 环境');
                }
                App.elements.deleteConfirm.panel.classList.remove('active');
                App.state.pendingDeleteItem = null;
            },
            cancelDelete() {
                App.elements.deleteConfirm.panel.classList.remove('active');
                App.state.pendingDeleteItem = null;
            },
        },

        hasStartedStoryData(rawVarData) {
            if (!rawVarData || typeof rawVarData !== 'object') return false;
            const isBlank = (v) => {
                if (v === null || v === undefined) return true;
                const s = String(v).trim();
                return !s || s === '未知' || s === '无' || s === '...' || s === '--';
            };
            const u = rawVarData.主角 || rawVarData.user || {};
            const w = rawVarData.世界 || {};
            const c = rawVarData.战斗 || {};
            const doc = u.引欲体系 || {};
            const ph = rawVarData.小手机 || {};
            const hasText = !isBlank(u.姓名 || u.name) || !isBlank(u.真实身份 || u.identity)
                || !isBlank(u.周围环境 || u.surroundings) || !isBlank(u.心理描写 || u.Psychological_description)
                || !isBlank(w.日期) || !isBlank(w.地点);
            const hasCollections = Object.keys(rawVarData.任务 || rawVarData.tasks || {}).length > 0
                || Object.keys(rawVarData.角色 || rawVarData.characters || {}).length > 0
                || Object.keys(u.物品栏 || u.Inventory || {}).length > 0
                || Object.keys(c.我方队伍 || {}).length > 0
                || Object.keys(c.敌方队伍 || {}).length > 0
                || (Array.isArray(ph.近期动态) && ph.近期动态.length > 0)
                || (rawVarData.特殊界面 && typeof rawVarData.特殊界面 === 'object' && Object.keys(rawVarData.特殊界面).length > 0);
            const hasState = c.状态 === '即将交战'
                || (doc.欲宫状态 && doc.欲宫状态 !== '未觉醒')
                || (doc.能量类型 && doc.能量类型 !== '无');
            return Boolean(hasText || hasCollections || hasState);
        },

        stopAwaitingPoll() {
            if (this.state.awaitingPollTimer) {
                clearTimeout(this.state.awaitingPollTimer);
                this.state.awaitingPollTimer = null;
            }
        },

        scheduleAwaitingPoll() {
            this.stopAwaitingPoll();
            if (this.state.hasVariableData) return;
            if (!this.state.awaitingPollStartedAt) this.state.awaitingPollStartedAt = Date.now();
            const elapsed = Date.now() - this.state.awaitingPollStartedAt;
            // 前 10 秒每 280ms 紧盯一次（秒接开局异步 init_vars），之后降频至 1.5s，60s 后停止
            if (elapsed > 60000) return;
            const delay = elapsed < 10000 ? 280 : 1500;
            this.state.awaitingPollTimer = setTimeout(() => {
                this.state.awaitingPollTimer = null;
                if (this.state.hasVariableData) return;
                const raw = DataStore.readStatData();
                if (this.hasStartedStoryData(raw)) {
                    this.refreshData({ stat_data: raw });
                } else {
                    this.scheduleAwaitingPoll();
                }
            }, delay);
        },

        startHostNameWatcher() {
            if (this.state.hostNameWatcherTimer) return;
            this.state.lastHostUserName = DataStore.getHostUserName();
            this.state.hostNameWatcherTimer = setInterval(() => {
                if (document.hidden) return;
                const cur = DataStore.getHostUserName();
                if (cur && cur !== this.state.lastHostUserName) {
                    this.state.lastHostUserName = cur;
                    this.refreshData();
                }
            }, 1200);
        },

        stopHostNameWatcher() {
            if (this.state.hostNameWatcherTimer) {
                clearInterval(this.state.hostNameWatcherTimer);
                this.state.hostNameWatcherTimer = null;
            }
        },

        refreshData(eventData) {
            const rawVarData = DataStore.readStatData(eventData);
            this.state.lastHostUserName = DataStore.getHostUserName() || this.state.lastHostUserName;
            this.state.hasVariableData = this.hasStartedStoryData(rawVarData);
            if (this.state.hasVariableData) {
                this.state.awaitingPollStartedAt = 0;
                this.stopAwaitingPoll();
            } else {
                this.scheduleAwaitingPoll();
            }
            this.state.parsedData = Parser.parseData(rawVarData || {});
            const prevUniqueId = this.state.uniqueId;
            if (this.state.parsedData.user.name) {
                this.state.uniqueId = this.state.parsedData.user.name.replace(/\s/g, '');
            }
            if (this.state.db && this.state.uniqueId && this.state.uniqueId !== prevUniqueId) {
                this.db.load(this.state.uniqueId).then(file => {
                    if (file) this.ui.updateAvatar(file);
                }).catch(() => {});
            }
            if (this.state.hasVariableData && this.state.parsedData.user.doc && this.state.parsedData.user.doc.status) {
                CravingTab.checkAndLogThreshold(
                    this.state.uniqueId,
                    this.state.parsedData.user.cravingVal,
                    this.state.parsedData.user.cravingType,
                );
            }
            this.ui.updateAll();
        },

        bindEvents() {
            const { settings, avatar, containers, rings, deleteConfirm } = App.elements;

            rings.power.addEventListener('click', () => {
                App.tabs.switchTo('doc');
            });
            rings.craving.addEventListener('click', () => {
                App.tabs.switchTo('craving');
            });

            deleteConfirm.panel.addEventListener('click', e => {
                if (e.target === deleteConfirm.panel) App.actions.cancelDelete();
            });

            deleteConfirm.btnConfirm.addEventListener('click', App.actions.confirmDelete);
            deleteConfirm.btnCancel.addEventListener('click', App.actions.cancelDelete);

            containers.inventoryTitle.addEventListener('click', () => {
                App.ui.hideInventoryPopover();
                containers.inventoryWrapper.classList.toggle('collapsed');
                containers.inventoryTitle.classList.toggle('collapsed');
            });
            document.addEventListener('click', () => App.ui.hideInventoryPopover());
            if (containers.homeLogTitle && containers.homeLogWrapper) {
                containers.homeLogTitle.addEventListener('click', () => {
                    containers.homeLogWrapper.classList.toggle('collapsed');
                    containers.homeLogTitle.classList.toggle('collapsed');
                });
            }

            // 手指在上方书签标签滑动时，顺带实时滑动切换界面
            const tabsBar = App.elements.tabsBar;
            if (tabsBar) {
                let scrubbing = false;
                let lastHoverId = '';
                const pickTabAtPoint = (clientX, clientY) => {
                    const el = document.elementFromPoint(clientX, clientY);
                    const btn = el && el.closest ? el.closest('.bookmark-tab') : null;
                    return btn ? btn.getAttribute('data-tab-id') : '';
                };
                tabsBar.addEventListener('touchstart', e => {
                    if (!e.touches || !e.touches[0]) return;
                    scrubbing = true;
                    lastHoverId = pickTabAtPoint(e.touches[0].clientX, e.touches[0].clientY) || '';
                }, { passive: true });
                tabsBar.addEventListener('touchmove', e => {
                    if (!scrubbing || !e.touches || !e.touches[0]) return;
                    const t = e.touches[0];
                    const id = pickTabAtPoint(t.clientX, t.clientY);
                    if (id && id !== lastHoverId && id !== App.state.activeTab) {
                        lastHoverId = id;
                        App.tabs.switchTo(id);
                    }
                }, { passive: true });
                tabsBar.addEventListener('touchend', () => {
                    scrubbing = false;
                    lastHoverId = '';
                }, { passive: true });
                tabsBar.addEventListener('touchcancel', () => {
                    scrubbing = false;
                    lastHoverId = '';
                }, { passive: true });

                // 桌面端按住鼠标拖动书签也支持滑切
                let mouseDown = false;
                tabsBar.addEventListener('pointerdown', e => {
                    if (e.pointerType === 'mouse' && e.button === 0) {
                        mouseDown = true;
                        lastHoverId = pickTabAtPoint(e.clientX, e.clientY) || '';
                    }
                });
                tabsBar.addEventListener('pointermove', e => {
                    if (!mouseDown || e.pointerType !== 'mouse') return;
                    const id = pickTabAtPoint(e.clientX, e.clientY);
                    if (id && id !== lastHoverId && id !== App.state.activeTab) {
                        lastHoverId = id;
                        App.tabs.switchTo(id);
                    }
                });
                window.addEventListener('pointerup', () => {
                    mouseDown = false;
                    lastHoverId = '';
                });
            }

            settings.perfToggle.addEventListener('change', () => App.settings.save());
            Object.values(settings.sliders).forEach(s => {
                if (s) s.addEventListener('input', App.throttle(() => App.settings.save(), 100));
            });
            settings.fontSelector.addEventListener('change', () => App.settings.save());
            settings.buttons.toggleLayout.addEventListener('click', () => App.settings.toggleLayout());
            settings.buttons.reset.addEventListener('click', () => App.settings.reset());
            (settings.themeButtons || []).forEach(btn => {
                btn.addEventListener('click', () => App.settings.setTheme(btn.getAttribute('data-theme-pick')));
            });

            containers.taskPanel.addEventListener('change', e => {
                if (e.target.name === 'tracked-task') {
                    localStorage.setItem(`trackedTask_${App.state.uniqueId}`, e.target.value);
                    App.ui.renderTaskDetails(document.getElementById('task-details-container'), e.target.value);
                }
            });

            avatar.addEventListener('click', () => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'image/*';
                input.onchange = async e => {
                    const file = e.target.files[0];
                    if (file) {
                        try { await App.db.save(App.state.uniqueId, file); App.ui.updateAvatar(file); }
                        catch { alert('保存头像失败！'); }
                    }
                };
                input.click();
            });

            window.addEventListener('keydown', e => {
                if (e.key === 'Escape' && App.state.wheelOpen) App.tabs.closeWheel();
            });
            window.addEventListener('resize', () => App.tabs.scheduleLayout());
            if (typeof ResizeObserver !== 'undefined' && App.elements.statusCard) {
                const ro = new ResizeObserver(() => App.tabs.scheduleLayout());
                ro.observe(App.elements.statusCard);
            }
            window.addEventListener('beforeunload', () => {
                if (App.state.currentAvatarUrl) URL.revokeObjectURL(App.state.currentAvatarUrl);
            });
        },

        async init() {
            try {
                DataStore.onMutated = (sd) => {
                    this.refreshData({ stat_data: sd });
                };
                eventOn(Mvu.events.VARIABLE_UPDATE_ENDED, data => {
                    this.refreshData(data);
                });
                try {
                    eventOn('garden:stat_data_updated', data => {
                        this.refreshData(data);
                    });
                } catch {}
                try {
                    const te = typeof tavern_events !== 'undefined' ? tavern_events : (window.parent && window.parent.tavern_events);
                    const personaEvents = [
                        te && te.PERSONA_CHANGED,
                        te && te.USER_AVATAR_UPDATED,
                        te && te.SETTINGS_UPDATED,
                        te && te.CHAT_CHANGED,
                        'persona_changed',
                        'user_avatar_updated',
                    ].filter(Boolean);
                    Array.from(new Set(personaEvents)).forEach(evtName => {
                        try { eventOn(evtName, () => this.refreshData()); } catch {}
                    });
                } catch {}
                window.addEventListener('message', e => {
                    if (e && e.data && e.data.type === 'garden:stat_data_updated') {
                        this.refreshData(e.data.payload);
                    }
                });
                window.addEventListener('keydown', e => {
                if (e.key === 'Escape' && App.state.wheelOpen) App.tabs.closeWheel();
            });
            window.addEventListener('resize', () => App.tabs.scheduleLayout());
            if (typeof ResizeObserver !== 'undefined' && App.elements.statusCard) {
                const ro = new ResizeObserver(() => App.tabs.scheduleLayout());
                ro.observe(App.elements.statusCard);
            }
            window.addEventListener('beforeunload', () => {
                    this.stopAwaitingPoll();
                    this.stopHostNameWatcher();
                });
                this.tabs.renderBar();
                this.refreshData();
                this.startHostNameWatcher();
                this.settings.load();
                this.bindEvents();
                await this.db.init();
                const avatarFile = await this.db.load(this.state.uniqueId);
                this.ui.updateAvatar(avatarFile);
            } catch (error) {
                console.error('Init Error:', error);
            }
        },
    };

    await App.init();
};

$(errorCatched(mvuInit));
