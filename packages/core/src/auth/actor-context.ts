export type ExecutionMode = 'cloud' | 'local';

export interface ActorContext {
  readonly userId: string;
  readonly name?: string | null;
  readonly email?: string | null;
  readonly emailVerified?: boolean;
  readonly activeOrganizationId?: string | null;
  readonly mode: ExecutionMode;
  readonly readOnly?: boolean;
  readonly scopes?: readonly string[];
}
