import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

export const listWorkspacesTool = {
  name: 'list_workspaces',
  description: 'List all workspaces (organizations) the user belongs to',
  inputSchema: {},
  handler: async (_args: {}, extra: RequestContext) => {
    const query = `
      query ListWorkspaces {
        myOrganizations {
          id
          name
          slug
          createdAt
        }
      }
    `;

    const data = await gqlRequest<{
      myOrganizations: Array<{
        id: string;
        name: string;
        slug: string;
        createdAt: string;
      }>;
    }>(query, {}, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.myOrganizations, null, 2),
        },
      ],
    };
  },
};
