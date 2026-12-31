import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || 'cashswap-dev-secret-change-in-production',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  dailySwapLimitInr: Number(process.env.DAILY_SWAP_LIMIT_INR || 5000),
  defaultSearchRadiusM: Number(process.env.DEFAULT_SEARCH_RADIUS_M || 1000),
  minSwapAmountInr: 100,
  maxSwapAmountInr: 5000,
  shopkeeperCommissionRate: 0.01, // Typical 1% informal cash-conversion commission (₹20 per ₹2,000)
  mdrTypicalRate: 0.015, // Typical 1.5% hidden MDR surcharge embedded in digital retail pricing
  devOtpMode: process.env.DEV_OTP_MODE !== 'false',
  databaseUrl: process.env.DATABASE_URL?.trim() || '',
  redisUrl: process.env.REDIS_URL?.trim() || '',
  dataFilePath: path.resolve(process.cwd(), 'data', 'cashswap-store.json'),
  requestTtlMinutes: 45,
  maxPinAttempts: 5,
};
