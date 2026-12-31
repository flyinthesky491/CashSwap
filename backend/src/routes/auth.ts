import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { store } from '../db/store';
import { requireAuth, signAuthToken } from '../middleware/auth';
import { isValidUpiId } from '../utils/upi';

export const authRouter = Router();

const sendOtpSchema = z.object({
  phone: z.string().min(8).max(20),
});

const verifyOtpSchema = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().length(6),
  displayName: z.string().min(2).max(60).optional(),
  upiId: z.string().max(120).optional().nullable(),
});

const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(60).optional(),
  upiId: z.string().max(120).optional().nullable(),
});

authRouter.post('/otp/send', (req, res) => {
  const parsed = sendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }
  const normalizedPhone = store.normalizePhone(parsed.data.phone);
  const code = store.createOtp(normalizedPhone);
  res.json({
    ok: true,
    phone: normalizedPhone,
    expiresInSeconds: 300,
    message: config.devOtpMode
      ? 'OTP generated in dev mode (use the preview code or 123456).'
      : 'OTP sent via SMS.',
    ...(config.devOtpMode ? { devOtp: code } : {}),
  });
});

authRouter.post('/otp/verify', (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid phone number or 6-digit OTP format.' });
    return;
  }
  const { phone, code, displayName, upiId } = parsed.data;
  if (upiId && upiId.trim() && !isValidUpiId(upiId)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. yourname@okaxis).' });
    return;
  }
  const valid = store.verifyOtp(phone, code);
  if (!valid) {
    res.status(401).json({ error: 'Incorrect or expired OTP. Please try again.' });
    return;
  }

  const user = store.upsertVerifiedUser(phone, displayName, upiId ?? undefined);
  const token = signAuthToken(user);
  res.json({
    token,
    user,
    dailyUsedInr: store.getDailyVolumeInr(user.id),
  });
});

authRouter.get('/me', requireAuth, (req, res) => {
  const user = req.user!;
  res.json({
    user,
    dailyUsedInr: store.getDailyVolumeInr(user.id),
    activeRequest: store.getUserOpenRequest(user.id) ?? null,
  });
});

authRouter.patch('/me', requireAuth, (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update payload.' });
    return;
  }
  const { displayName, upiId } = parsed.data;
  if (upiId && upiId.trim() && !isValidUpiId(upiId)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. yourname@ybl).' });
    return;
  }
  const updated = store.updateUserProfile(req.user!.id, {
    displayName,
    upiId: upiId === undefined ? undefined : upiId?.trim() || null,
  });
  res.json({ user: updated });
});
