/* global module, process */
// Keep native and LAN previews at the root. The staging web export shares
// its hostname with the API and lives under /play/.
module.exports = ({ config }) =>
  process.env.GOING_ONCE_WEB_BETA === '1'
    ? { ...config, experiments: { ...config.experiments, baseUrl: '/play' } }
    : config;
