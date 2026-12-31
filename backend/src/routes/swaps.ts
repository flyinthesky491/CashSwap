import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { store } from '../db/store';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { emitBoardRefresh, emitMatchUpdate } from '../socket/handlers';
import { calculateCommissionSaved } from '../utils/matching';
import { isValidUpiId } from '../utils/upi';

export const swapsRouter = Router();

const broadcastSchema = z.object({
  mode: z.enum(['CASH_TO_UPI', 'UPI_TO_CASH']),
  amountInr: z.number().int().min(config.minSwapAmountInr).max(config.maxSwapAmountInr),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusM: z.number().int().min(100).max(5000).optional(),
  upiId: z.string().max(120).optional().nullable(),
  note: z.string().max(200).optional().nullable(),
  landmarkLabel: z.string().max(160).optional().nullable(),
  exactAmountOnly: z.boolean().optional(),
  autoMatchNearest: z.boolean().optional(),
});

const nearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusM: z.coerce.number().int().min(100).max(5000).default(1500),
  mode: z.enum(['CASH_TO_UPI', 'UPI_TO_CASH']).optional(),
  amountInr: z.coerce.number().int().min(100).max(5000).optional(),
});

/**
 * Live radar board of nearby OPEN peer requests (visible before login for instant UX).
 */
swapsRouter.get('/nearby', optionalAuth, (req, res) => {
  const parsed = nearbyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    return;
  }
  const { lat, lng, radiusM, mode, amountInr } = parsed.data;
  store.ensureSeedPeers(lat, lng);

  if (mode && amountInr) {
    const candidates = store.findNearbyCandidates({
      userId: req.user?.id || 'anonymous',
      mode,
      amountInr,
      latitude: lat,
      longitude: lng,
      radiusM,
    });
    res.json({
      mode,
      amountInr,
      radiusM,
      commissionSavedInr: calculateCommissionSaved(amountInr),
      candidates,
      board: store.getNearbyOpenBoard(lat, lng, radiusM),
    });
    return;
  }

  res.json({
    radiusM,
    board: store.getNearbyOpenBoard(lat, lng, radiusM),
  });
});

/**
 * Re-center simulated demo peers around a custom location (great for GPS simulator testing).
 */
swapsRouter.post('/seed-area', (req, res) => {
  const parsed = z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid latitude and longitude required.' });
    return;
  }
  store.ensureSeedPeers(parsed.data.latitude, parsed.data.longitude);
  emitBoardRefresh();
  res.json({
    ok: true,
    board: store.getNearbyOpenBoard(parsed.data.latitude, parsed.data.longitude, 1500),
  });
});

/**
 * Broadcast user's liquidity request & compute nearest opposite-mode peers.
 */
swapsRouter.post('/broadcast', requireAuth, (req, res) => {
  const parsed = broadcastSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check amount (₹100–₹5,000), mode, and GPS location.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }
  const input = parsed.data;
  if (input.mode === 'CASH_TO_UPI' && input.upiId && !isValidUpiId(input.upiId)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. yourname@okaxis) to receive UPI.' });
    return;
  }

  store.ensureSeedPeers(input.latitude, input.longitude);

  try {
    const swapRequest = store.createSwapRequest({
      userId: req.user!.id,
      mode: input.mode,
      amountInr: input.amountInr,
      latitude: input.latitude,
      longitude: input.longitude,
      radiusM: input.radiusM,
      upiId: input.upiId,
      note: input.note,
      landmarkLabel: input.landmarkLabel,
    });

    const candidates = store.findNearbyCandidates({
      userId: req.user!.id,
      mode: swapRequest.mode,
      amountInr: swapRequest.amountInr,
      latitude: swapRequest.latitude,
      longitude: swapRequest.longitude,
      radiusM: swapRequest.radiusM,
      exactAmountOnly: input.exactAmountOnly,
    });

    let autoMatch = null;
    if (input.autoMatchNearest && candidates.length > 0 && candidates[0].exactAmountMatch) {
      const match = store.createMatchFromRequests(
        swapRequest.id,
        candidates[0].request.id,
        req.user!.id
      );
      emitMatchUpdate(match, 'match:created');
      autoMatch = store.enrichMatch(match, req.user!.id);
    }

    emitBoardRefresh();
    res.status(201).json({
      request: swapRequest,
      candidates,
      autoMatch,
      dailyUsedInr: store.getDailyVolumeInr(req.user!.id),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

swapsRouter.get('/mine', requireAuth, (req, res) => {
  res.json({
    activeRequest: store.getUserOpenRequest(req.user!.id) ?? null,
    dailyUsedInr: store.getDailyVolumeInr(req.user!.id),
    dailyLimitInr: req.user!.dailyLimitInr,
  });
});

swapsRouter.delete('/:id', requireAuth, (req, res) => {
  try {
    const cancelled = store.cancelSwapRequest(String(req.params.id), req.user!.id);
    emitBoardRefresh();
    res.json({ request: cancelled });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
