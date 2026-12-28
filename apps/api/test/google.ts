import { vi } from 'vitest';

export const GOOGLE_TOKEN_ADDRESS = 'https://oauth2.googleapis.com/token';
const realFetch = globalThis.fetch;

/** Answers in Google's place. Every other request, such as the test's own, goes through. */
export function whenGoogleIsAsked(answer: () => Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const address = input instanceof Request ? input.url : String(input);
    return address.startsWith(GOOGLE_TOKEN_ADDRESS) ? answer() : realFetch(input, init);
  });
}

interface GooglePerson {
  readonly email: string;
  readonly verified?: boolean;
  readonly id?: string;
  readonly name?: string;
}

function part(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** What Google's token address answers for one person. The tokens are made up. */
export function googleSays({
  email,
  verified = true,
  id = 'google-person-1',
  name = 'A Name From Google',
}: GooglePerson) {
  const claims = {
    iss: 'https://accounts.google.com',
    sub: id,
    email,
    email_verified: verified,
    name,
    picture: 'https://pictures.example/1.png',
  };
  return () =>
    Promise.resolve(
      Response.json({
        access_token: 'made-up-access-token',
        refresh_token: 'made-up-refresh-token',
        id_token: `${part({ alg: 'RS256' })}.${part(claims)}.made-up-signature`,
        expires_in: 3600,
        token_type: 'Bearer',
        scope: 'openid email profile',
      }),
    );
}
