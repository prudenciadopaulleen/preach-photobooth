const app = require('./server.js');
const PORT = process.env.PORT || 3000;

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  app.listen(PORT, () => {
    console.log('TAG Photobooth Server listening on http://localhost:' + PORT);
  });
}

// Explicit 2-argument HTTP handler for Vercel Serverless (Express 5 has app.length === 3)
module.exports = (req, res) => {
  return app(req, res);
};
