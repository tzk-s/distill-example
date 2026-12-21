import { Prisma } from '@/generated/prisma/client';
import type { Db } from './data/common';

// Better Auth の OAuth の表（公開版の MCP、docs/adr/0009-remote-mcp-oauth.md）を Prisma で扱うための調整。
// Better Auth は「値のない一覧」を null で渡し、null と空の一覧 [] を区別する（例：許すスコープが null なら制限なし、[] なら何も許さない）。
// Prisma の一覧の列（String[]）は null を持てないので、これらの列は Json? にし、null を DB の NULL（Prisma.DbNull）にして入れる。

const NULLABLE_LISTS: Record<string, readonly string[]> = {
  OauthClient: [
    'scopes',
    'clientCredentialsScopes',
    'contacts',
    'postLogoutRedirectUris',
    'grantTypes',
    'responseTypes',
  ],
  OauthResource: ['allowedScopes'],
  OauthRefreshToken: ['resources', 'requestedUserInfoClaims'],
  OauthAccessToken: ['resources', 'requestedUserInfoClaims'],
  OauthConsent: ['resources', 'requestedUserInfoClaims'],
};

function fixNulls(data: unknown, fields: readonly string[]): void {
  if (Array.isArray(data)) {
    for (const row of data) {
      fixNulls(row, fields);
    }
    return;
  }
  if (data === null || typeof data !== 'object') {
    return;
  }
  const record = data as Record<string, unknown>;
  for (const field of fields) {
    if (record[field] === null) {
      record[field] = Prisma.DbNull;
    }
  }
}

/** Better Auth に渡す DB。OAuth の表への書き込みだけ、null の一覧を DB の NULL にする */
export function authDb(db: Db): Db {
  return db.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, args, query }) {
          const fields = NULLABLE_LISTS[model];
          if (fields !== undefined && args !== null && typeof args === 'object') {
            const a = args as Record<string, unknown>;
            fixNulls(a['data'], fields);
            fixNulls(a['create'], fields);
            fixNulls(a['update'], fields);
          }
          return query(args);
        },
      },
    },
  }) as unknown as Db;
}
