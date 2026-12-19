'use strict';
const tracker = (() => {
  function validate(state) {
    if (state?.version !== 2 || !state.name?.trim() || !Number.isInteger(state.percent * 10) ||
        state.percent < 0 || state.percent > 100 || typeof state.percent !== 'number' ||
        !Array.isArray(state.rewards) || !Array.isArray(state.history)) throw Error('共享数据格式异常，已停止写入。');
    return state;
  }
  function change(state, action) {
    validate(state);
    if (state.history.some(h => h.id === action.id)) return state;
    const {id, at, type} = action;
    const event = {id, at, type};
    const next = {...state, history: [event, ...state.history]};
    switch (type) {
      case 'adjust': {
        const delta = Math.round(action.delta * 10);
        if (!Number.isInteger(delta) || !delta || Math.abs(delta) > 1000) throw Error('请输入 0.1 到 100 之间的调整幅度。');
        const percent = (Math.round(state.percent * 10) + delta) / 10;
        if (percent > 100 || percent < 0) throw Error('进度范围是 0% 至 100%，请减小调整幅度。');
        Object.assign(event, {from: state.percent, to: percent, delta: delta/10, reason: action.reason.trim().slice(0,120)});
        next.percent = percent;
        break;
      }
      case 'rename': {
        const name = action.name.trim();
        if (!name || name.length > 40 || name === state.name) throw Error('请填写不同的新名称，最多 40 字。');
        Object.assign(event, {from: state.name, to: name});
        next.name = name;
        break;
      }
      case 'reward': {
        const {date, description, image} = action;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !description.trim() || description.length > 500 ||
            !/^photos\/[0-9a-f-]{36}\.jpg$/.test(image)) throw Error('请检查奖励日期、描述和图片。');
        event.description = description.trim();
        next.rewards = [{id, date, description:event.description, image}, ...state.rewards]
          .sort((a,b) => b.date.localeCompare(a.date));
        break;
      }
      default: throw Error('无法识别的操作。');
    }
    return next;
  }
  return {validate, change};
})();
if (typeof module !== 'undefined') module.exports = tracker;
