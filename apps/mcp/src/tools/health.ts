import fetch from 'node-fetch';

export const healthTool = {
  name: 'check_health',
  description: 'Check the health and reachability of LogyxCode services.',
  inputSchema: {}, // Empty shape is fine for Zod
  handler: async () => {
    const services = [
      {
        name: 'API',
        url: process.env.API_URL || 'http://localhost:5000/health',
      },
      { name: 'Web', url: process.env.WEB_URL || 'http://localhost:3001' },
    ];

    const results = await Promise.all(
      services.map(async (service) => {
        try {
          const res = await fetch(service.url, { method: 'GET' });
          return `${service.name}: ${res.ok ? 'UP' : 'DOWN'} (${res.status})`;
        } catch (error: unknown) {
          const message =
            error instanceof Error ? error.message : String(error);
          return `${service.name}: UNREACHABLE (${message})`;
        }
      }),
    );

    return {
      content: [{ type: 'text', text: results.join('\n') }],
    };
  },
};
