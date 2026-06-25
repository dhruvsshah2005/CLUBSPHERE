// backend/config/db.js
const mongoose = require('mongoose');
const { z } = require('zod');
require('dotenv').config();

// Define a strict runtime schema blueprint for environment variables using Zod
const envSchema = z.object({
  PORT: z.string().default('5000'),
  NODE_ENV: z.enum(['development', 'production', 'test']),
  MONGO_URI: z.string().url({ message: "Invalid MongoDB Connection URI string." }),
  JWT_SECRET: z.string().min(10, { message: "JWT Secret must be at least 10 characters long." }),
  JWT_REFRESH_SECRET: z.string().min(10, { message: "JWT Refresh Secret must be at least 10 characters long." }),
  REDIS_URL: z.string().url({ message: "Invalid Redis Endpoint URI string." }),
  GEMINI_API_KEY: z.string({ required_error: "Gemini API Key parameter is missing from environment layout." }),
RAZORPAY_KEY_ID: z.string({ required_error: "Razorpay Key ID parameters are missing." }),
RAZORPAY_KEY_SECRET: z.string({ required_error: "Razorpay Secret Key parameter is missing." }),
RAZORPAY_WEBHOOK_SECRET: z.string({ required_error: "Razorpay Webhook verification hash is missing." })
});

// Run synchronous validation at runtime configuration load
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ CRITICAL ERROR: Environment Configuration Validation Failed!');
  console.error(JSON.stringify(parsedEnv.error.format(), null, 2));
  process.exit(1); // Force immediate process termination
}

const env = parsedEnv.data;

// Async MongoDB connection execution block
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(env.MONGO_URI);
    console.log(`📡 MongoDB Core Instance Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`💥 Database Driver Initialization Failure: ${error.message}`);
    process.exit(1);
  }
};

module.exports = { connectDB, env };