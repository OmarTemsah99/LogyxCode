import type { LogyxMcpTool } from '../types.js';

export function createHealthTool(
  checkHealth?: () => Promise<string>,
): LogyxMcpTool {
  return {
    name: 'check_health',
    description: 'Check the health and reachability of LogyxCode services.',
    inputSchema: {},
    handler: async () => {
      const text = checkHealth
        ? await checkHealth()
        : 'LogyxCode MCP Server: UP';
      return {
        content: [{ type: 'text', text }],
      };
    },
  };
}
