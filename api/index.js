const app = require('../server.js');

// Explicit 2-argument HTTP handler for Vercel Serverless (Express 5 has app.length === 3)
module.exports = (req, res) => {
  return app(req, res);
};
