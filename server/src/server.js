require('dotenv').config();

const mongoose = require('mongoose');
const app = require('./app');

const PORT = process.env.PORT || 3001;

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('mongoose connected');
    app.listen(PORT, () => {
      console.log(`server listening on :${PORT}`);
    });
  })
  .catch((err) => {
    console.error('mongoose connect error:', err.message);
    process.exit(1);
  });