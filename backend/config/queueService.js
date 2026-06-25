// backend/config/queueService.js
const { Queue } = require('bullmq');
const { env } = require('./db');

// Define a structural system task queue named 'notificationQueue'
const notificationQueue = new Queue('notificationQueue', {
  connection: {
    url: env.REDIS_URL,
    tls: {
      rejectUnauthorized: false
    }
  }
});

/**
 * Pushes a structural email job payload asynchronously into the Redis backing stream
 * @param {string} email - Recipient mail address
 * @param {string} subject - Mail title banner
 * @param {string} body - Operational content text body
 */
const enqueueNotification = async (email, subject, body) => {
  await notificationQueue.add('sendEmailJob', { email, subject, body }, {
    attempts: 3, // Automatically re-run tasks up to 3 times if external SMTP APIs fail
    backoff: {
      type: 'exponential',
      delay: 5000 // Wait 5 seconds, then 10, then 20 if structural faults arise
    }
  });
};

/**
 * Pushes a certificate generation task into the BullMQ queue
 */
const enqueueCertificate = async (email, studentName, eventTitle, clubName, eventId) => {
  await notificationQueue.add('generateCertificateJob', { email, studentName, eventTitle, clubName, eventId }, {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000
    }
  });
};

module.exports = { enqueueNotification, enqueueCertificate };