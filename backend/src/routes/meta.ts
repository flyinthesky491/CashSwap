import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { spatialInfra } from '../db/postgres';
import { store } from '../db/store';
import { getLocalSafeZones } from '../utils/geo';
import { calculateCommissionSaved, calculateMdrAvoided } from '../utils/matching';

export const metaRouter = Router();

metaRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'cashswap-p2p-api',
    timestamp: new Date().toISOString(),
    spatialEngine: spatialInfra.status,
  });
});

metaRouter.get('/stats', (_req, res) => {
  res.json({
    ...store.getPlatformStats(),
    spatialEngine: spatialInfra.status.mode,
    dailyLimitInr: config.dailySwapLimitInr,
  });
});

metaRouter.get('/safe-zones', (req, res) => {
  const parsed = z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
    })
    .safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    return;
  }
  res.json({
    safeZones: getLocalSafeZones(parsed.data.lat, parsed.data.lng),
  });
});

metaRouter.get('/savings-calculator', (req, res) => {
  const amount = Math.min(50000, Math.max(100, Number(req.query.amount || 2000)));
  const shopkeeperCut = calculateCommissionSaved(amount);
  const mdrMarkup = calculateMdrAvoided(amount);
  res.json({
    amountInr: amount,
    cashSwapFeeInr: 0,
    cashSwapReceivedInr: amount,
    shopkeeperFeeRatePct: config.shopkeeperCommissionRate * 100,
    shopkeeperCutInr: shopkeeperCut,
    shopkeeperReceivedInr: amount - shopkeeperCut,
    typicalMdrMarkupPct: config.mdrTypicalRate * 100,
    mdrAvoidedInr: mdrMarkup,
  });
});
