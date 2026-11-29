const app = require('./server.js');
const PORT = process.env.PORT || 3000;

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log('TAG Photobooth Server listening on http://localhost:' + PORT);
  });
}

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
