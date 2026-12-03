import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { commandDefinitions } from '../src/commands/registry.js';
import { buildInputSchema } from '../src/commands/framework.js';
import { ERROR_CATALOG } from '../src/output/errors.js';
import {
  PEER_CASH_READ_TOOL_NAMES,
  PEER_CASH_WRITE_TOOL_NAMES,
} from '../src/mcp/cash.js';

function commandName(path: string[]): string {
  return `peer ${path.join(' ')}`;
}

async function main(): Promise<void> {
  const toolCatalog = commandDefinitions.map((definition) => ({
    name: commandName(definition.path),
    path: definition.path,
    description: definition.description,
    parameter_schema: buildInputSchema(definition),
    auth_required: Boolean(definition.requireWallet || definition.authRequired),
    dangerous: Boolean(definition.dangerous),
    read_only: definition.readOnly,
  }));

  const errorCatalog = Object.entries(ERROR_CATALOG).map(([code, entry]) => ({
    code,
    category: entry.category,
    retryable: entry.retryable,
    retry_after_ms: null,
    suggestion: entry.suggestion,
    docs_url: null,
  }));

  const mcpDefinitions = commandDefinitions.filter(
    (definition) => definition.exposeInMcp !== false,
  );
  const mcpReadOnlyCount = mcpDefinitions.filter(
    (definition) => definition.readOnly,
  ).length;
  const runtimeManifest = {
    schema_version: 1,
    package: 'peer-protocol-cli',
    source: {
      commands: 'src/commands/registry.ts',
      cash_tools: 'src/mcp/cash.ts',
      errors: 'src/output/errors.ts',
    },
    cli: {
      commands: commandDefinitions.length,
      read_only: commandDefinitions.filter((definition) => definition.readOnly)
        .length,
      write: commandDefinitions.filter((definition) => !definition.readOnly)
        .length,
    },
    mcp: {
      profiles: {
        'read-only': {
          tools: mcpReadOnlyCount + PEER_CASH_READ_TOOL_NAMES.length,
          signs_or_broadcasts: false,
        },
        cash: {
          tools:
            PEER_CASH_READ_TOOL_NAMES.length + PEER_CASH_WRITE_TOOL_NAMES.length,
          signs_or_broadcasts: false,
        },
        full: {
          tools:
            mcpDefinitions.length +
            PEER_CASH_READ_TOOL_NAMES.length +
            PEER_CASH_WRITE_TOOL_NAMES.length,
          signs_or_broadcasts: 'only when the MCP process starts with --yes',
        },
      },
    },
  };

  const catalogs = Object.entries({
    'agents/tool-catalog.json': toolCatalog,
    'agents/error-catalog.json': errorCatalog,
    'agents/runtime-manifest.json': runtimeManifest,
  }).map(([path, value]) => [path, Buffer.from(JSON.stringify(value, null, 2))] as const);

  // --check compares the committed bytes and writes nothing.
  if (process.argv.includes('--check')) {
    const drifted = [];
    for (const [path, bytes] of catalogs) {
      if (!(await readFile(path)).equals(bytes)) drifted.push(path);
    }
    if (drifted.length > 0) {
      console.error(`Out of date: ${drifted.join(', ')}. Run \`npm run build\` and commit the result.`);
      process.exitCode = 1;
    }
    return;
  }

  await mkdir('agents', { recursive: true });
  for (const [path, bytes] of catalogs) await writeFile(path, bytes);
}

void main();
