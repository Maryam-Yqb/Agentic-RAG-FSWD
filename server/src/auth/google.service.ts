import { Injectable, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';

export type GoogleIdentity = { id: string; email: string | null };

/** Checks the ID token that Google's sign-in button hands to the browser. */
@Injectable()
export class GoogleService {
  private readonly client = new OAuth2Client();

  get clientId() {
    return process.env.GOOGLE_CLIENT_ID || null;
  }

  async verify(credential: string): Promise<GoogleIdentity> {
    const ticket = await this.client
      .verifyIdToken({ idToken: credential, audience: this.clientId! })
      .catch(() => null);
    const payload = ticket?.getPayload();
    if (!payload?.sub) throw new UnauthorizedException('Google sign-in failed');
    return { id: payload.sub, email: payload.email_verified && payload.email ? payload.email.toLowerCase() : null };
  }
}
