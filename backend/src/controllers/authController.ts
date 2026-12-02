import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME } from '../middlewares/authGuard.js';
import { resetLoginRateLimitForKey } from '../middlewares/loginRateLimit.js';
import { loginSchema } from '../schemas/authSchema.js';
import { authService } from '../services/authService.js';

function getAuthCookieOptions() {
  const sameSite = env.COOKIE_SAME_SITE;
  const secure = env.NODE_ENV === 'production' || sameSite === 'none';

  return {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  } as const;
}

export const authController = {
  async login(request: FastifyRequest, reply: FastifyReply) {
    const parsed = loginSchema.parse(request.body);
    const result = await authService.login(request.server, parsed);
    resetLoginRateLimitForKey(request);

    reply.setCookie(AUTH_COOKIE_NAME, result.token, {
      ...getAuthCookieOptions(),
      maxAge: 60 * 60 * 12,
    });

    const wantsBearerToken = request.headers['x-auth-client'] === 'bearer';
    if (wantsBearerToken) {
      return reply.status(200).send(result);
    }

    return reply.status(200).send({
      user: result.user,
    });
  },

  async logout(_request: FastifyRequest, reply: FastifyReply) {
    reply.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions());

    return reply.status(204).send();
  },

  async me(request: FastifyRequest, reply: FastifyReply) {
    const session = await authService.getCurrentSession(request.auth!.userId);
    return reply.status(200).send(session);
  },

  async wsTicket(request: FastifyRequest, reply: FastifyReply) {
    const auth = request.auth!;
    const ticket = request.server.jwt.sign(
      {
        userId: auth.userId,
        role: auth.role,
        tenantId: auth.tenantId,
        purpose: 'ws_tracking',
      },
      { expiresIn: '60s' }
    );

    return reply.status(200).send({ ticket });
  },
};
