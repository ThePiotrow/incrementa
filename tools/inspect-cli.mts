import { inspect } from './inspect.mjs';

try {
  const result = await inspect(process.argv.slice(2));
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Inspection failed');
  process.exitCode = 1;
}
