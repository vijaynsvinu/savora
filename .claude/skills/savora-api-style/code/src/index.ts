import { app } from './app.js';
import { env } from './config/env.js';
import { prisma } from './utils/prisma.js';

const server = app.listen(env.PORT, () => {
  console.log(`Listening on port ${env.PORT}`);
});

// Finish open requests and close the database before the process ends
const shutDown = async () => {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGTERM', shutDown);
process.on('SIGINT', shutDown);
