require('dotenv').config();
const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const initSocketServer = require('./sockets');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectDB();

    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);
    app.set('io', io);

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`GullyGreek Articles API + Socket.io running at:`);
      console.log(`  Local:   http://localhost:${PORT}`);
      console.log(`  Network: http://0.0.0.0:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
