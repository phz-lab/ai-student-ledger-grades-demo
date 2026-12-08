// The two GitHub Pages projects share an origin. Keep their saved demo state separate.
const prefix = 'student-ledger-grades:';

export const previewStorage = {
  getItem(key) {
    return window.localStorage.getItem(prefix + key);
  },
  setItem(key, value) {
    window.localStorage.setItem(prefix + key, value);
  },
};
