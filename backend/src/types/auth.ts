export type UserRole = 'SUPER_ADMIN' | 'MANAGER' | 'DRIVER';

export interface AuthPayload {
  userId: string;
  role: UserRole;
  tenantId: string | null;
  purpose?: 'session' | 'ws_tracking';
}

export interface AuthContext extends AuthPayload {
  name: string;
  email: string;
  tenantName: string | null;
  tenantStatus: string | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthPayload;
    user: AuthPayload;
  }
}
