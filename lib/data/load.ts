import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { toIsoDate } from '../dates';
import type { SiteData } from './schema';
import { formatIssues, validateDataset, type DataIssue, type RawDataset, type ValidationResult } from './validate';

/** Real data, written by pull request. */
export const DATA_DIR = 'data';
/** Clearly fake sample data, used only when data/ does not exist. */
export const SAMPLE_DATA_DIR = path.join('tests', 'fixtures', 'data');

const isYamlFile = (fileName: string) => /\.ya?ml$/i.test(fileName);

function readYamlFile(filePath: string, label: string, errors: DataIssue[]): unknown {
  try {
    return parseYaml(fs.readFileSync(filePath, 'utf8'));
  } catch (cause) {
    errors.push({ file: label, message: `could not be parsed as YAML: ${(cause as Error).message}` });
    return undefined;
  }
}

function readYamlDir(dir: string, folder: string, errors: DataIssue[]): Record<string, unknown> {
  const folderPath = path.join(dir, folder);
  const result: Record<string, unknown> = {};
  if (!fs.existsSync(folderPath)) return result;
  for (const fileName of fs.readdirSync(folderPath).sort()) {
    if (!isYamlFile(fileName)) continue;
    const before = errors.length;
    const value = readYamlFile(path.join(folderPath, fileName), `${folder}/${fileName}`, errors);
    if (errors.length === before) result[fileName] = value;
  }
  return result;
}

function readOptionalYaml(dir: string, relativePath: string, errors: DataIssue[]): unknown {
  const filePath = path.join(dir, relativePath);
  if (!fs.existsSync(filePath)) return undefined;
  return readYamlFile(filePath, relativePath, errors);
}

/** Reads every YAML file under a data directory without validating it. */
export function readRawDataset(dir: string): { raw: RawDataset; errors: DataIssue[] } {
  const errors: DataIssue[] = [];
  const raw: RawDataset = {
    providers: readYamlDir(dir, 'providers', errors),
    harnesses: readYamlDir(dir, 'harnesses', errors),
    rules: readYamlDir(dir, 'rules', errors),
    pricing: readOptionalYaml(dir, path.join('pricing', 'api.yaml'), errors),
    changes: readOptionalYaml(dir, 'changes.yaml', errors),
  };
  return { raw, errors };
}

/** Reads and validates a data directory. Never throws for data problems; check `errors`. */
export function loadDataDir(dir: string, options: { today?: string } = {}): ValidationResult {
  const { raw, errors: readErrors } = readRawDataset(dir);
  const result = validateDataset(raw, options);
  return { ...result, errors: [...readErrors, ...result.errors] };
}

export interface ResolvedDataDir {
  /** Absolute path of the directory that will be read. */
  dir: string;
  /** True when the fixtures are being used, so the site must show the "sample data" banner. */
  isSample: boolean;
}

/**
 * Picks the data directory: `DATA_DIR` if set, else data/ if it exists, else the
 * sample fixtures in tests/fixtures/data/.
 */
export function resolveDataDir(cwd: string = process.cwd(), env: Record<string, string | undefined> = process.env): ResolvedDataDir {
  const sampleDir = path.resolve(cwd, SAMPLE_DATA_DIR);
  const override = env.DATA_DIR?.trim();
  if (override) {
    const dir = path.resolve(cwd, override);
    return { dir, isSample: dir === sampleDir };
  }
  const realDir = path.resolve(cwd, DATA_DIR);
  if (fs.existsSync(realDir)) return { dir: realDir, isSample: false };
  return { dir: sampleDir, isSample: true };
}

export class DataValidationError extends Error {
  constructor(
    public readonly dir: string,
    public readonly issues: DataIssue[],
  ) {
    super(`Data validation failed for ${dir} (${issues.length} error${issues.length === 1 ? '' : 's'}):\n${formatIssues(issues)}`);
    this.name = 'DataValidationError';
  }
}

export interface LoadedSite extends ResolvedDataDir {
  data: SiteData;
  warnings: DataIssue[];
  /** Build date (UTC), used for stale badges rendered into static HTML. */
  today: string;
}

let cached: LoadedSite | undefined;

/** Loads the site's data once per process. Throws DataValidationError, which fails the build. */
export function loadSite(): LoadedSite {
  if (cached) return cached;
  const resolved = resolveDataDir();
  const today = toIsoDate(new Date());
  const result = loadDataDir(resolved.dir, { today });
  if (result.errors.length > 0) throw new DataValidationError(resolved.dir, result.errors);
  cached = { ...resolved, data: result.data, warnings: result.warnings, today };
  return cached;
}
