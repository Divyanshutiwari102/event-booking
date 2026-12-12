import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Injects the authenticated user's id, always sourced from the JWT token
 * (never from the request body). Returns req.user.sub.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user?.sub;
  },
);