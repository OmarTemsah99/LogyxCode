import { jest } from '@jest/globals';

export const betterAuth = jest.fn(() => ({
  handler: jest.fn(),
  api: {},
}));

export const organization = jest.fn(() => ({ id: 'organization' }));
export const createOrganization = jest.fn();
export const updateOrganization = jest.fn();
export const deleteOrganization = jest.fn();
export const addMember = jest.fn();
export const removeMember = jest.fn();
export const updateMemberRole = jest.fn();
export const inviteMember = jest.fn();
export const cancelInvitation = jest.fn();
export const mcp = jest.fn(() => ({ id: 'mcp' }));
export const bearer = jest.fn(() => ({ id: 'bearer' }));
export const jwt = jest.fn(() => ({ id: 'jwt' }));

export const prismaAdapter = jest.fn();

export const defaultAc = {
  newRole: jest.fn((statements: Record<string, unknown>) => ({
    statements,
    authorize: jest.fn(),
  })),
  statements: {},
};

export const defaultRoles = {
  owner: { statements: {}, authorize: jest.fn() },
  admin: { statements: {}, authorize: jest.fn() },
  member: { statements: {}, authorize: jest.fn() },
};
