'use strict';
// Commands that take a while, by kind
const JS = '(npm|pnpm|yarn|bun)', JSC = '(npm|pnpm|yarn|bun|composer)';
const SORTS = [
  ['install', `${JS} (ci|install|i|update)\\b|composer (install|update|require)\\b|(python3? -m )?pip3? install\\b|dotnet restore|brew install\\b`],
  ['db', 'php artisan (migrate|db:seed)'],
  ['types', `${JSC}( run)? types?\\b|(npx )?tsc\\b`],
  ['lint', `${JSC}( run)? (lint|format)|(npx )?(eslint|prettier)\\b|\\S*\\b(pint|phpstan)\\b|cargo clippy`],
  ['test', `${JSC}( run)? test|(npx )?(vitest|jest|playwright test)\\b|node --test\\b|(php )?\\S*\\b(pest|phpunit|paratest)\\b|php artisan test\\b|(python3? -m )?pytest\\b|(dotnet|cargo|go) test\\b|\\S*gradlew?\\S* .*test`],
  ['build', `${JSC}( run)? build|(npx )?(vite|next|nuxt|astro|ng|webpack) build\\b|(dotnet|cargo|go) (build|publish)\\b|docker( buildx| compose)?( -\\S+ \\S+)* build\\b|xcodebuild\\b|\\S*gradlew?\\S* .*(build|assemble|bundle)`],
].map(([k, r]) => [k, new RegExp(`^(${r})`)]);

// [kind, command] of the first long command in a shell line, or null
function commandSort(line) {
  for (let c of String(line || '').split(/&&|\|\||[;|\n]/)) {
    c = c.trim().replace(/\s+/g, ' ').replace(/^(\w+=\S+ )+/, '');
    for (const [k, r] of SORTS) if (r.test(c)) return [k, c];
  }
  return null;
}
module.exports = { commandSort };
