export const platform = {
  native: false,
  request(path, options) {
    return fetch('/api/' + path, options);
  },
  async initialize() {},
  async rememberSession() {},
  async forgetSession() {},
};
