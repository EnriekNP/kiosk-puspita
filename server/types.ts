import { Request } from 'express';

export type UserRole = 'admin' | 'user';

export type SessionPayload = {
  sub: string;
  username: string;
  role: UserRole;
  exp: number;
  iat: number;
};

export type AuthenticatedRequest = Request & {
  authUser?: SessionPayload;
};
