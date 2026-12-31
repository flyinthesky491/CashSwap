import { Router } from 'express';
import { z } from 'zod';
import { store } from '../db/store';
import { requireAuth } from '../middleware/auth';
import { emitBoardRefresh, emitMatchUpdate } from '../socket/handlers';
import { isValidUtr } from '../utils/upi';

export const matchesRouter = Router();

matchesRouter.use(requireAuth);

matchesRouter.get('/', (req, res) => {
  const matches = store.listMatchesForUser(req.user!.id).map((m) => store.enrichMatch(m, req.user!.id));
  res.json({ matches });
});

matchesRouter.post('/', (req, res) => {
  const parsed = z
    .object({
      myRequestId: z.string().uuid(),
      targetRequestId: z.string().uuid(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid myRequestId and targetRequestId are required.' });
    return;
  }
  try {
    const myReq = store.getSwapRequestById(parsed.data.myRequestId);
    if (!myReq || myReq.userId !== req.user!.id) {
      res.status(403).json({ error: 'You can only match using your own active swap request.' });
      return;
    }
    const match = store.createMatchFromRequests(
      parsed.data.myRequestId,
      parsed.data.targetRequestId,
      req.user!.id
    );
    emitMatchUpdate(match, 'match:created');
    emitBoardRefresh();
    res.status(201).json(store.enrichMatch(match, req.user!.id));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

matchesRouter.get('/:id', (req, res) => {
  const match = store.getMatchById(req.params.id);
  if (!match) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }
  if (match.cashHolderId !== req.user!.id && match.upiHolderId !== req.user!.id) {
    res.status(403).json({ error: 'Not authorized to view this match.' });
    return;
  }
  res.json(store.enrichMatch(match, req.user!.id));
});

matchesRouter.post('/:id/accept', (req, res) => {
  try {
    const match = store.acceptMatch(req.params.id, req.user!.id);
    emitMatchUpdate(match);
    res.json(store.enrichMatch(match, req.user!.id));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

matchesRouter.post('/:id/verify-pin', (req, res) => {
  const parsed = z.object({ pin: z.string().regex(/^\d{4}$/) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter the exact 4-digit session PIN.' });
    return;
  }
  try {
    const match = store.verifyMatchPin(req.params.id, req.user!.id, parsed.data.pin);
    emitMatchUpdate(match);
    res.json(store.enrichMatch(match, req.user!.id));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

matchesRouter.post('/:id/upi-utr', (req, res) => {
  const parsed = z.object({ utr: z.string().min(10).max(22) }).safeParse(req.body);
  if (!parsed.success || !isValidUtr(parsed.data.utr)) {
    res.status(400).json({ error: 'Enter a valid 10–22 character UPI Transaction Reference (UTR).' });
    return;
  }
  try {
    const match = store.submitUpiUtr(req.params.id, req.user!.id, parsed.data.utr);
    emitMatchUpdate(match);
    res.json(store.enrichMatch(match, req.user!.id));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

matchesRouter.post('/:id/confirm', (req, res) => {
  try {
    const match = store.confirmReceived(req.params.id, req.user!.id);
    emitMatchUpdate(match);
    emitBoardRefresh();
    res.json(store.enrichMatch(match, req.user!.id));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

matchesRouter.post('/:id/cancel', (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 120) : undefined;
  try {
    const match = store.cancelMatch(req.params.id, req.user!.id, reason);
    emitMatchUpdate(match);
    emitBoardRefresh();
    res.json(store.enrichMatch(match, req.user!.id));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

matchesRouter.post('/:id/rate', (req, res) => {
  const parsed = z
    .object({
      stars: z.number().int().min(1).max(5),
      tags: z.array(z.string().max(40)).max(5).default([]),
      comment: z.string().max(240).optional().nullable(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a rating between 1 and 5 stars.' });
    return;
  }
  try {
    const rating = store.submitRating({
      matchId: req.params.id,
      raterId: req.user!.id,
      stars: parsed.data.stars,
      tags: parsed.data.tags,
      comment: parsed.data.comment,
    });
    const match = store.getMatchById(req.params.id)!;
    emitMatchUpdate(match);
    res.status(201).json({ rating, match: store.enrichMatch(match, req.user!.id) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
