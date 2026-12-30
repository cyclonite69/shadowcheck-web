export {};

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

describe('docker/entrypoint.sh local secrets mode', () => {
  const entrypointPath = path.join(__dirname, '../../docker/entrypoint.sh');
  const entrypoint = fs.readFileSync(entrypointPath, 'utf8');

  test('skips the Secrets Manager fetch before any AWS CLI call', () => {
    const skipIndex = entrypoint.indexOf('Local secrets mode: skipping AWS Secrets Manager fetch');
    const fetchIndex = entrypoint.indexOf('Fetching secrets from AWS Secrets Manager');

    expect(skipIndex).toBeGreaterThan(-1);
    expect(fetchIndex).toBeGreaterThan(-1);
    expect(skipIndex).toBeLessThan(fetchIndex);
    expect(entrypoint).toContain('SHADOWCHECK_SECRETS_MODE');
  });

  test('does not invoke aws when SHADOWCHECK_SECRETS_MODE=local', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-entrypoint-'));
    const awsStub = path.join(dir, 'aws');
    fs.writeFileSync(awsStub, '#!/bin/sh\necho AWS_CALLED\nexit 1\n');
    fs.chmodSync(awsStub, 0o755);

    const runner = path.join(dir, 'run-local-secrets.sh');
    fs.writeFileSync(
      runner,
      `#!/bin/sh
set -eu
PATH="${dir}:$PATH"
SHADOWCHECK_SECRETS_MODE=local
AWS_SECRET_NAME=shadowcheck/config
${entrypoint.slice(entrypoint.indexOf('load_runtime_secrets()'), entrypoint.indexOf('load_runtime_secrets\n'))}
load_runtime_secrets
`
    );
    fs.chmodSync(runner, 0o755);

    const output = execFileSync('sh', [runner], { encoding: 'utf8' });
    expect(output).toContain('Local secrets mode: skipping AWS Secrets Manager fetch');
    expect(output).not.toContain('AWS_CALLED');
    expect(output).not.toContain('Fetching secrets from AWS Secrets Manager');
  });

  test('local compose override defaults the API container to local secrets mode', () => {
    const composeDev = fs.readFileSync(
      path.join(__dirname, '../../docker-compose.dev.yml'),
      'utf8'
    );
    expect(composeDev).toContain('SHADOWCHECK_SECRETS_MODE: ${SHADOWCHECK_SECRETS_MODE:-local}');
  });
});
