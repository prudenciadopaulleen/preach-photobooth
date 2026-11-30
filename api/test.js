module.exports = (req, res) => {
  try {
    const s = require('../server.js');
    res.status(200).json({ status: 'server.js loaded', typeofServer: typeof s });
  } catch (err) {
    res.status(200).json({ error: err.message, stack: err.stack });
  }
};
