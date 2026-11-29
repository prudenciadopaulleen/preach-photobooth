const app = require('../server.js');

// Explicit 2-argument HTTP handler with safe Express callback for Vercel Serverless
module.exports = (req, res) => {
  return app(req, res, (err) => {
    if (err) {
      console.error('Unhandled serverless error:', err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
      }
    } else if (!res.headersSent) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Route not found: ' + req.url }));
    }
  });
};
