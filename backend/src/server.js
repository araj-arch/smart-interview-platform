import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import { connectDB } from './config/db.js';

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Backend running on http://127.0.0.1:${PORT}`);
      console.log(`Health check: http://127.0.0.1:${PORT}/api/health`);
    });
  } catch (err) {
    console.error('\nCould not connect to MongoDB.');
    console.error('Make sure MongoDB is running on mongodb://127.0.0.1:27017');
    console.error(`Detail: ${err.message}\n`);
    process.exit(1);
  }
}

start();
