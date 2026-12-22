import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export interface IAuthUser {
  userId: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: IAuthUser;
    }
  }
}

// Reads "Authorization: Bearer <token>" and puts the user on req.user
export const authenticate = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (!token) throw new AppError(401, 'Please sign in.');

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as IAuthUser;

    req.user = {
      userId: payload.userId,
      email: payload.email,
    };
  } catch {
    // jwt.verify throws for a bad signature or an expired token. Both mean "sign in again"
    throw new AppError(401, 'Your session has expired. Please sign in again.');
  }

  next();
};
