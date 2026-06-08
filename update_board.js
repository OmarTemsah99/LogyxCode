const fs = require('fs');
const file = 'apps/web/components/ThoughtsBoard/ThoughtsBoard.tsx';
let content = fs.readFileSync(file, 'utf8');

// Add Loader2 import
if (!content.includes('Loader2,')) {
    content = content.replace('Import,', 'Import,\n  Loader2,');
}

// Add state
if (!content.includes('const [exportingProjectId, setExportingProjectId] = React.useState<string | null>(null);')) {
    content = content.replace(
        'const handleExport = useCallback(',
        'const [exportingProjectId, setExportingProjectId] = React.useState<string | null>(null);\n\n    const handleExport = useCallback('
    );
}

// Modify handleExport
if (!content.includes('setExportingProjectId(targetProjectId);')) {
    content = content.replace(
        'async (targetProjectId: string) => {',
        'async (targetProjectId: string) => {\n        setExportingProjectId(targetProjectId);'
    );
    content = content.replace(
        /await importFromPersonal\(\{\s+variables: \{\s+projectId: targetProjectId,\s+fokeraIds: fokeraIds.length > 0 \? fokeraIds : undefined,\s+bubbleIds: bubbleIds.length > 0 \? bubbleIds : undefined,\s+\},\s+\}\);/g,
        'try {\n          await importFromPersonal({\n            variables: {\n              projectId: targetProjectId,\n              fokeraIds: fokeraIds.length > 0 ? fokeraIds : undefined,\n              bubbleIds: bubbleIds.length > 0 ? bubbleIds : undefined,\n            },\n          });\n        } finally {\n          setExportingProjectId(null);\n        }'
    );
}

// Modify Button rendering
if (!content.includes('exportingProjectId === project.id')) {
    content = content.replace(
        /<Button\n(\s+)key=\{project\.id\}\n(\s+)variant="ghost"\n(\s+)className="w-full justify-start text-left hover:bg-\[#6155f5\]\/10"\n(\s+)onClick=\{.*?\}\n(\s+)disabled=\{isExporting\}\n(\s+)>\n(\s+)\{project\.name\}\n(\s+)<\/Button>/g,
        '<Button\n$1key={project.id}\n$2variant="ghost"\n$3className="w-full justify-start text-left hover:bg-[#6155f5]/10"\n$4onClick={() => handleExport(project.id)}\n$5disabled={isExporting}\n$6>\n$7{exportingProjectId === project.id && (\n$7  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />\n$7)}\n$7{project.name}\n$8</Button>'
    );
}

fs.writeFileSync(file, content);
