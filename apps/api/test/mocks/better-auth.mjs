import { jest } from '@jest/globals';

export const betterAuth = jest.fn(() => ({
  handler: jest.fn(),
  api: {},
}));
export const organization = jest.fn(() => ({ id: 'organization' }));
export const username = jest.fn(() => ({ id: 'username' }));
export const prismaAdapter = jest.fn(() => ({}));
export const toNodeHandler = jest.fn((auth) => auth.handler);
export const fromNodeHeaders = jest.fn(() => ({}));
export const auth = {
  api: {
    getSession: jest.fn(),
    listOrganizations: jest.fn(),
  },
};
