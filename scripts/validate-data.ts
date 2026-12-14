/**
 * Validates the data directory against the data contract.
 * Runs automatically before `npm run build`; exits 1 on any error.
 *
 *   npm run validate                 # data/, or the sample fixtures if data/ is absent
 *   npm run validate -- some/dir     # a specific directory
 */
import path from 'node:path';
import { loadDataDir, resolveDataDir } from '../lib/data/load';
import { formatIssues } from '../lib/data/validate';

const explicitDir = process.argv[2];
const resolved = explicitDir
  ? { dir: path.resolve(explicitDir), isSample: false }
  : resolveDataDir();
const relativeDir = path.relative(process.cwd(), resolved.dir) || '.';

const { data, errors, warnings } = loadDataDir(resolved.dir);

console.log(`Validating ${relativeDir}${resolved.isSample ? ' (sample data: data/ does not exist)' : ''}`);
console.log(
  `  ${data.providers.length} providers, ${data.providers.reduce((sum, provider) => sum + provider.plans.length, 0)} plans, ` +
    `${data.harnesses.length} harnesses, ${data.rules.length} rules, ${data.models.length} priced models, ${data.changes.length} changes`,
);

if (warnings.length > 0) {
  console.warn(`\n${warnings.length} warning${warnings.length === 1 ? '' : 's'} (these do not fail the build):`);
  console.warn(formatIssues(warnings));
}

if (errors.length > 0) {
  console.error(`\n${errors.length} error${errors.length === 1 ? '' : 's'}:`);
  console.error(formatIssues(errors));
  console.error('\nData validation failed.');
  process.exit(1);
}

console.log('\nData is valid.');
