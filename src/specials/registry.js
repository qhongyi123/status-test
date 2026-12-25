/* === 特殊开局前端注册表：后续新增特殊交互面板只需在此登记一行 === */
const SpecialRegistry = {
    widgets: {
        [SpecialContractS101.type]: SpecialContractS101,
    },

    getWidget(specialState) {
        const type = specialState && specialState.类型;
        return type ? (this.widgets[type] || null) : null;
    },

    isPending(specialState) {
        const widget = this.getWidget(specialState);
        if (!widget) return false;
        return typeof widget.isPending === 'function' ? widget.isPending(specialState) : false;
    },

    render(container, specialState) {
        if (!container) return;
        const widget = this.getWidget(specialState);
        if (!widget) {
            container.innerHTML = '';
            return;
        }
        widget.render(container, specialState);
    }
};
