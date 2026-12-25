import { z } from 'zod';

export const PLUGIN_UI_SLOTS = [
  'kanban-header',
  'workspace-header',
  'document-toolbar',
  'command-palette',
] as const;

export const pluginUiSlotSchema = z.enum(PLUGIN_UI_SLOTS);
export type PluginUiSlot = z.infer<typeof pluginUiSlotSchema>;

export const pluginUiIconSchema = z.enum([
  'sparkles',
  'clipboard-list',
  'bar-chart-3',
  'file-text',
  'git-branch',
  'terminal',
  'puzzle',
  'zap',
  'check-square',
  'clock',
  'activity',
]);
export type PluginUiIcon = z.infer<typeof pluginUiIconSchema>;

export const pluginUiContributionSchema = z.object({
  id: z.string().min(1).max(64),
  slot: pluginUiSlotSchema,
  label: z.string().trim().min(1).max(48),
  tooltip: z.string().trim().max(160).optional(),
  icon: pluginUiIconSchema.optional(),
  actionKind: z.enum(['query', 'command']),
  actionName: z.string().min(1).max(120),
  requiresProject: z.boolean().optional(),
  requiresDocument: z.boolean().optional(),
});
export type PluginUiContribution = z.infer<typeof pluginUiContributionSchema>;

export const pluginUiMetricSchema = z.object({
  label: z.string().trim().min(1).max(64),
  value: z.union([z.string().max(120), z.number()]),
  hint: z.string().trim().max(120).optional(),
  tone: z.enum(['default', 'success', 'warning', 'danger']).optional(),
});
export type PluginUiMetric = z.infer<typeof pluginUiMetricSchema>;

export const pluginUiItemSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(300).optional(),
  badge: z.string().trim().max(48).optional(),
  documentId: z.string().min(1).max(120).optional(),
});
export type PluginUiItem = z.infer<typeof pluginUiItemSchema>;

export const pluginUiFollowUpActionSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().min(1).max(48),
  actionKind: z.enum(['query', 'command']),
  actionName: z.string().min(1).max(120),
  input: z.record(z.string(), z.unknown()).optional(),
  variant: z.enum(['solid', 'outline', 'secondary', 'destructive']).optional(),
  requiresProject: z.boolean().optional(),
  requiresDocument: z.boolean().optional(),
});
export type PluginUiFollowUpAction = z.infer<
  typeof pluginUiFollowUpActionSchema
>;

export const pluginUiViewSchema = z.object({
  kind: z.literal('logyx.ui.view.v1'),
  title: z.string().trim().min(1).max(160),
  subtitle: z.string().trim().max(300).optional(),
  metrics: z.array(pluginUiMetricSchema).max(24).optional(),
  markdown: z.string().optional(),
  items: z.array(pluginUiItemSchema).max(100).optional(),
  actions: z.array(pluginUiFollowUpActionSchema).max(12).optional(),
  openDocumentId: z.string().min(1).max(120).optional(),
  emptyMessage: z.string().trim().max(240).optional(),
});
export type PluginUiView = z.infer<typeof pluginUiViewSchema>;

export function isPluginUiView(raw: unknown): raw is PluginUiView {
  return pluginUiViewSchema.safeParse(raw).success;
}

export function extractPluginUiView(result: unknown): PluginUiView | null {
  const direct = pluginUiViewSchema.safeParse(result);
  if (direct.success) {
    return direct.data;
  }
  if (result && typeof result === 'object' && 'uiView' in result) {
    const nested = pluginUiViewSchema.safeParse(
      (result as Record<string, unknown>).uiView,
    );
    if (nested.success) {
      return nested.data;
    }
  }
  return null;
}
