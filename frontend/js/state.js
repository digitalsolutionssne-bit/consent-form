// Shared reactive client state

export const AppState = {
  user: null,
  settings: {},
  forms: [],
  directory: {
    students: [],
    caregivers: [],
    links: [],
    groups: [],
    groupMembers: []
  },
  activeView: 'dashboard',
  activeFormId: null,
  silentRefresh: null,
  listeners: new Set(),

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },

  notify(domain = 'all') {
    for (const fn of this.listeners) {
      try {
        fn(domain);
      } catch (e) {
        console.error('[state listener]', e);
      }
    }
  }
};
