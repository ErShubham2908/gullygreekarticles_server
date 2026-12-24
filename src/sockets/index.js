const { Server } = require('socket.io');

function initSocketServer(httpServer) {
  const clientOrigin = process.env.CLIENT_URL || 'http://localhost:3000';
  const allowedOrigins = clientOrigin.split(',').map((s) => s.trim());

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  function emitReaderCount(slug) {
    const roomName = `article:${slug}`;
    const room = io.sockets.adapter.rooms.get(roomName);
    const count = room ? room.size : 0;
    io.to(roomName).emit('article:readers', { slug, count });
  }

  io.on('connection', (socket) => {
    socket.data.articleRooms = new Set();

    socket.on('user:register', ({ userId } = {}) => {
      if (userId) {
        socket.join(`user:${userId}`);
      }
    });

    socket.on('article:join', ({ slug } = {}) => {
      if (!slug) return;
      const roomName = `article:${slug}`;
      socket.join(roomName);
      socket.data.articleRooms.add(slug);
      emitReaderCount(slug);
    });

    socket.on('article:leave', ({ slug } = {}) => {
      if (!slug) return;
      const roomName = `article:${slug}`;
      socket.leave(roomName);
      socket.data.articleRooms.delete(slug);
      emitReaderCount(slug);
    });

    socket.on('disconnect', () => {
      for (const slug of socket.data.articleRooms) {
        emitReaderCount(slug);
      }
    });
  });

  return io;
}

module.exports = initSocketServer;
