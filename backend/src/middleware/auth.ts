import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { store } from '../db/store';
import type { User } from '../types';

export interface AuthPayload {
  sub: string;
  phone: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export function signAuthToken(user: User): string {
  const payload: AuthPayload = { sub: user.id, phone: user.phone };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '7d' });
}

export function verifyAuthToken(token: string): AuthPayload {
  return jwt.verify(token, config.jwtSecret) as AuthPayload;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please verify your phone number.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = verifyAuthToken(token);
    const user = store.getUserById(payload.sub);
    if (!user) {
      res.status(401).json({ error: 'User session no longer valid.' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = verifyAuthToken(header.slice('Bearer '.length).trim());
      req.user = store.getUserById(payload.sub);
    } catch {
      // Ignore invalid token on optional routes
    }
  }
  next();
}
