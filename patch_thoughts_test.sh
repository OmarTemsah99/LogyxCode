#!/bin/bash

# Mock prisma correctly for the IDOR check in tests
sed -i '/const mockPrisma = {/a \  project: { findUnique: jest.fn().mockResolvedValue({ organizationId: '\''org1'\'' }) },\n  member: { findFirst: jest.fn().mockResolvedValue({ id: '\''member1'\'' }) },' apps/api/src/thoughts-board/thoughts-board.resolver.spec.ts
