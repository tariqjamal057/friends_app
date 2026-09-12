import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser, JwtPayload } from '../auth.types';

/** Attaches `req.user` when a valid Bearer token is present; never rejects. */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthUser;
    }>();
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return true;
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(auth.slice('Bearer '.length));
      if (payload.type === 'access') {
        req.user = { id: payload.sub, role: payload.role };
      }
    } catch {
      // Anonymous access — token missing/expired is fine here.
    }
    return true;
  }
}
