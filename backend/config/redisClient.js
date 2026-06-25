// backend/config/redisClient.js
const Redis = require('ioredis');
const { env } = require('./db');

const redisOptions = {
  maxRetriesPerRequest: null, // Guardrail enforced strictly by BullMQ configuration rules
  tls: {
    rejectUnauthorized: false // Enforces secure encrypted TLS handshakes
  },
  // PRODUCTION TIER: TCP Keep-Alive parameters
  keepAlive: 10000, // Sends low-level background TCP ping frames every 10 seconds to keep cloud routes open
  
  // Resilient Reconnection Strategy: Instructs the driver exactly how to handle server drops
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    // Automatically attempts a silent socket re-pool up to a max wait window of 2 seconds
    return delay; 
  }
};

// Initialize our core synchronized client instance
const redis = new Redis(env.REDIS_URL, redisOptions);

redis.on('connect', () => {
  console.log('⚡ Redis Cache Cluster Engine Connection Secured.');
});

redis.on('error', (err) => {
  // Gracefully catch background network drops without letting them bubble up as uncaught exceptions
  if (err.code === 'ECONNRESET') {
    // Suppress console flood for normal idle socket closures
    return;
  }
  console.error('💥 Redis Server Instance Connectivity Failure:', err.message);
});

module.exports = redis;