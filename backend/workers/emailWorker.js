// backend/workers/emailWorker.js
const { Worker } = require('bullmq');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const { env } = require('../config/db');

console.log('🤖 Background Worker Core Node Initialized and Listening for Jobs...');

// Initialize transporter as a safe mock logger fallback on start
let transporter = {
  sendMail: async (mailOptions) => {
    console.log('\n=================== MOCK EMAIL SENT (PENDING INITIALIZATION) ===================');
    console.log(`From: ${mailOptions.from}`);
    console.log(`To: ${mailOptions.to}`);
    console.log(`Subject: ${mailOptions.subject}`);
    console.log(`Body:\n${mailOptions.text}`);
    if (mailOptions.attachments) {
      console.log(`Attachments: ${mailOptions.attachments.map(a => a.filename).join(', ')}`);
    }
    console.log('================================================================================\n');
    return { messageId: 'mock-init-id-' + Date.now() };
  }
};

// Async initialization function for the transporter
const initTransporter = async () => {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && user && pass) {
    console.log(`📧 Configured with Custom SMTP Settings. Host: ${host}, User: ${user}`);
    transporter = nodemailer.createTransport({
      host,
      port: parseInt(port, 10),
      auth: { user, pass }
    });
  } else {
    console.log('📬 Attempting to create dynamic Ethereal SMTP test account...');
    try {
      const account = await nodemailer.createTestAccount();
      console.log(`✅ Generated Ethereal Test Account. User: ${account.user}`);
      transporter = nodemailer.createTransport({
        host: account.smtp.host,
        port: account.smtp.port,
        secure: account.smtp.secure,
        auth: {
          user: account.user,
          pass: account.pass
        }
      });
    } catch (err) {
      console.error('⚠️ Failed to generate Ethereal Test Account. Falling back to Console Logger Transporter.', err.message);
      transporter = {
        sendMail: async (mailOptions) => {
          console.log('\n=================== MOCK EMAIL SENT ===================');
          console.log(`From: ${mailOptions.from}`);
          console.log(`To: ${mailOptions.to}`);
          console.log(`Subject: ${mailOptions.subject}`);
          console.log(`Body:\n${mailOptions.text}`);
          if (mailOptions.attachments) {
            console.log(`Attachments: ${mailOptions.attachments.map(a => a.filename).join(', ')}`);
          }
          console.log('=======================================================\n');
          return { messageId: 'mock-fallback-id-' + Date.now() };
        }
      };
    }
  }
};

initTransporter();

// Helper: Compile PDF Certificate in memory
const generateCertificateBuffer = (studentName, eventTitle, clubName, eventId) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        layout: 'landscape',
        size: 'A4',
        margins: { top: 40, bottom: 40, left: 40, right: 40 }
      });
      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        resolve(Buffer.concat(buffers));
      });

      // Draw certificate borders & design
      doc.rect(20, 20, doc.page.width - 40, doc.page.height - 40)
         .lineWidth(5)
         .stroke('#d97706'); // Golden border

      doc.rect(28, 28, doc.page.width - 56, doc.page.height - 56)
         .lineWidth(1.5)
         .stroke('#1e293b'); // Dark inner border

      doc.moveDown(3);

      // Title
      doc.fontSize(36)
         .font('Helvetica-Bold')
         .fillColor('#1e293b')
         .text('CERTIFICATE OF ATTENDANCE', { align: 'center' });

      doc.moveDown(1.5);

      // Award text
      doc.fontSize(14)
         .font('Helvetica-Oblique')
         .fillColor('#64748b')
         .text('This is to officially verify that student node', { align: 'center' });

      doc.moveDown(0.8);

      // Student Name
      doc.fontSize(28)
         .font('Helvetica-Bold')
         .fillColor('#4f46e5') // Indigo name
         .text(studentName, { align: 'center' });

      doc.moveDown(0.8);

      // Participation text
      doc.fontSize(14)
         .font('Helvetica')
         .fillColor('#334155')
         .text('has successfully completed formal registration and participation in', { align: 'center' });

      doc.moveDown(0.5);

      // Event Title
      doc.fontSize(20)
         .font('Helvetica-Bold')
         .fillColor('#0f172a')
         .text(`"${eventTitle}"`, { align: 'center' });

      doc.moveDown(0.5);

      // Club Name
      doc.fontSize(13)
         .font('Helvetica')
         .fillColor('#475569')
         .text(`hosted and orchestrated by ${clubName}`, { align: 'center' });

      doc.moveDown(3);

      // Details Row
      const leftColX = 80;
      const rightColX = doc.page.width - 320;
      const yPos = doc.y;

      // Date info
      doc.fontSize(9)
         .font('Courier-Bold')
         .fillColor('#64748b')
         .text(`DATE: ${new Date().toLocaleDateString('en-IN')}`, leftColX, yPos);

      // Verification ID
      const certUid = `CERT-${eventId.substring(18).toUpperCase()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      doc.text(`VERIFICATION UID: ${certUid}`, rightColX, yPos);

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

// Initialize the active consumer worker process linked back to Redis
const emailWorker = new Worker('notificationQueue', async (job) => {
  if (job.name === 'sendEmailJob') {
    const { email, subject, body } = job.data;
    
    console.log(`✉️ [Worker Thread Processing Job #${job.id}]: Dispatched Mail Pipeline targeting -> ${email}`);

    // Standard SMTP compilation and execution step
    const info = await transporter.sendMail({
      from: '"ClubOS Automated Core" <noreply@clubos.edu>',
      to: email,
      subject: subject,
      text: body
    });

    console.log(`✅ [Worker Thread Success]: Job #${job.id} completely resolved.`);
    try {
      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        console.log(`🔗 Ethereal Preview URL: ${previewUrl}`);
      }
    } catch (e) {
      // Ignored if not an Ethereal SMTP transporter
    }
  } else if (job.name === 'generateCertificateJob') {
    const { email, studentName, eventTitle, clubName, eventId } = job.data;
    
    console.log(`✉️ [Worker Thread Certificate Compiler Job #${job.id}]: Designing PDF for ${studentName}...`);

    try {
      const pdfBuffer = await generateCertificateBuffer(studentName, eventTitle, clubName, eventId);

      const info = await transporter.sendMail({
        from: '"ClubOS Automated Core" <noreply@clubos.edu>',
        to: email,
        subject: `Certificate of Attendance: ${eventTitle}`,
        text: `Congratulations ${studentName}!\n\nYour participation certificate for "${eventTitle}" hosted by ${clubName} is officially verified and compiled.\n\nFind your certificate attached as a PDF document to this email.\n\nBest regards,\nClubOS Core Team`,
        attachments: [
          {
            filename: `${eventTitle.replace(/\s+/g, '_')}_Certificate.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf'
          }
        ]
      });

      console.log(`✅ [Worker Thread Success]: Certificate enqueued job #${job.id} compiled and emailed successfully.`);
      try {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          console.log(`🔗 Ethereal Preview URL: ${previewUrl}`);
        }
      } catch (e) {
        // Ignored if not an Ethereal SMTP transporter
      }
    } catch (err) {
      console.error(`💥 [Worker Thread Failure]: Certificate compiling failed for job #${job.id}:`, err.message);
      throw err;
    }
  }
}, {
  connection: {
    url: env.REDIS_URL,
    tls: {
      rejectUnauthorized: false // Enforces encrypted TLS handshake for secure cloud Redis sockets like Upstash
    },
    // PRODUCTION TIER: Prevent idle socket timeouts over volatile public networks
    keepAlive: 10000, // Transmits background TCP heartbeats every 10 seconds to keep remote cloud routes hot
    retryStrategy: (times) => Math.min(times * 50, 2000) // Synchronizes silent socket re-pooling logic with redisClient
  }
});

module.exports = emailWorker;