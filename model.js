'use strict';

// IDs survive a round trip between devices. A deletion retains only its ID and time.
const tracker = (() => {
  const initial = () => ({version: 1, goal: 10, entries: []});
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const day = new Date(value + 'T00:00:00Z');
    return Number.isFinite(day.valueOf()) && day.toISOString().slice(0,10) === value;
  }

  function parse(raw) {
    const {version, goal, entries} = JSON.parse(raw);
    if (version !== 1 || !Number.isInteger(goal) || goal < 1 || goal > 9999 ||
        !Array.isArray(entries)) throw Error('Invalid file');
    const seen = new Set();
    const clean = entries.map(({id, updated, deleted, title, date, note}) => {
      if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
          seen.has(id) || !Number.isSafeInteger(updated) || updated < 1 || updated > 8640000000000000) {
        throw Error('Invalid record');
      }
      seen.add(id);
      if (deleted === true) return {id, updated, deleted};
      if (typeof title !== 'string' || !title.trim() || title.length > 100 ||
          typeof note !== 'string' || note.length > 800 || !validDate(date)) throw Error('Invalid content');
      return {id, updated, title: title.trim(), date, note: note.trim()};
    });
    return {version, goal, entries: clean};
  }

  function merge(local, incoming) {
    const rows = new Map(local.entries.map(item => [item.id, item]));
    const changes = {add: 0, edit: 0, remove: 0};
    for (const item of incoming.entries) {
      const old = rows.get(item.id);
      if (old && (old.updated > item.updated ||
          (old.updated === item.updated && (old.deleted || !item.deleted)))) continue;
      if (!item.deleted) {
        if (!old || old.deleted) changes.add++;
        else changes.edit++;
      } else if (old && !old.deleted) changes.remove++;
      rows.set(item.id, item);
    }
    return {state: {...local, entries: [...rows.values()]}, changes};
  }

  function summary(state) {
    const list = state.entries.filter(row => !row.deleted)
      .sort((a,b) => b.date.localeCompare(a.date) || b.updated - a.updated);
    const percent = list.length >= state.goal ? 100 : Math.floor(100 * list.length / state.goal);
    return {list, percent};
  }
  return {initial, parse, merge, summary};
})();
if (typeof module !== 'undefined') module.exports = tracker;
