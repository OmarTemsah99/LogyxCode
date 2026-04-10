import { jest } from '@jest/globals';

export const createId = jest.fn(() => 'mock-cuid');
export const isCuid = jest.fn(() => true);
