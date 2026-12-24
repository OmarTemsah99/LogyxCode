import type { ActorContext } from '@logyx/core';
import type { UserSession } from '@thallesp/nestjs-better-auth';

export interface RequestActorFlags {
  readonly apiKeyReadOnly?: boolean;
}

function readActiveOrganizationId(session: UserSession): string | null {
  const sessionRecord = session.session as
    | { activeOrganizationId?: unknown }
    | undefined;
  return typeof sessionRecord?.activeOrganizationId === 'string' &&
    sessionRecord.activeOrganizationId.length > 0
    ? sessionRecord.activeOrganizationId
    : null;
}

export function createAnonymousActor(): ActorContext {
  return {
    userId: 'anonymous',
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: true,
  };
}

export function toActorContext(
  session?: UserSession | null,
  req?: RequestActorFlags | null,
): ActorContext | null {
  const user = session?.user as
    | {
        id?: unknown;
        name?: unknown;
        email?: unknown;
        emailVerified?: unknown;
      }
    | undefined;

  if (!user || typeof user.id !== 'string' || user.id.length === 0) {
    return null;
  }

  return {
    userId: user.id,
    name: typeof user.name === 'string' ? user.name : null,
    email: typeof user.email === 'string' ? user.email : null,
    emailVerified: Boolean(user.emailVerified),
    activeOrganizationId: readActiveOrganizationId(session as UserSession),
    mode: 'cloud',
    readOnly: Boolean(req?.apiKeyReadOnly),
  };
}
