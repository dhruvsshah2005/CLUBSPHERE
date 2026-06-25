// backend/middleware/authValidation.js
const { z } = require('zod');

const signupSchema = z.object({
  name: z.string({ required_error: "Name is required" }).trim().min(2, "Name must be at least 2 characters"),
  email: z.string({ required_error: "Email is required" }).email("Invalid email format"),
  password: z.string({ required_error: "Password is required" }).min(5, "Password must be at least 5 characters"),
  role: z.string().optional().default('student'),
  interests: z.array(z.string()).optional().default([]),
  skills: z.array(z.string()).optional().default([])
});

const loginSchema = z.object({
  email: z.string({ required_error: "Email is required" }).email("Invalid email format"),
  password: z.string({ required_error: "Password is required" })
});

module.exports = { signupSchema, loginSchema };