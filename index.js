const app = require('./server.js');
const PORT = process.env.PORT || 3000;

// On local machine, start HTTP port listener. On Vercel, export app handler directly!
if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  app.listen(PORT, () => {
    console.log('TAG Photobooth Server listening on http://localhost:' + PORT);
  });
}

module.exports = app;
