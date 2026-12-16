"""Exercise the private debug container with no Docker daemon or listening socket."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

from django.conf import settings
from django.test import SimpleTestCase


FAKE_DOCKER = r'''
import json, os, sys
from pathlib import Path

args = sys.argv[1:]
state = Path('labels')
with open('calls', 'a') as log:
    print(json.dumps(args), file=log)
print('private Docker diagnostics', file=sys.stderr)
if args[0] == 'ps':
    labels = state.read_text().splitlines() if state.exists() else []
    if state.exists() and all(v[6:] in labels for v in args if v.startswith('label=')):
        print('a' * 64)
elif args[0] == 'version':
    print(os.getenv('VERSION', '28.1.0'))
elif args[0] == 'compose' and 'run' in args:
    if state.exists():
        sys.exit(1)
    labels = [args[i+1] for i, v in enumerate(args) if v == '--label']
    labels.extend(['com.docker.compose.project=example', 'com.docker.compose.service=backend',
                   'com.docker.compose.oneoff=True'])
    if os.getenv('RACE'):
        labels = [v for v in labels if not v.startswith('io.ancore.debug.owner=')]
    state.write_text('\n'.join(labels))
    print('a' * 64)
    if os.getenv('RACE'):
        sys.exit(1)
elif args[0] == 'port':
    print(os.getenv('BIND', '127.0.0.1:51828'))
elif args[0] == 'exec':
    print('private health details')
    sys.exit(1 if os.getenv('UNHEALTHY') else 0)
elif args[0] == 'rm':
    state.unlink()
    print(args[-1])
else:
    sys.exit(1)
'''


class PrivateDebugTests(SimpleTestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.state = self.root / 'labels'
        (self.root / 'docker.py').write_text(FAKE_DOCKER)

    def debug(self, action, expected=None, **options):
        # Never resolve the real Docker CLI, even if the script changes.
        script = '''
            docker() { "$PYTHON" docker.py "$@"; }
            . "$CLI/runtime.sh"
            . "$CLI/debug.sh"
            ancore_debug "$1"
        '''
        env = dict(PATH=str(self.root), PYTHON=sys.executable, CLI=str(settings.BASE_DIR / 'deploy/cli'),
                   ANCORE_COMPOSE='plugin', ANCORE_ROOT=str(self.root), ANCORE_ENV='deploy/.env',
                   ANCORE_PROJECT_NAME='example', **options)
        result = subprocess.run(['/bin/sh', '-eu', '-c', script, 'test', action], cwd=self.root, env=env,
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.stderr, '')
        self.assertEqual(result.stdout, '' if expected is None else f'{expected}\n')
        self.assertEqual(result.returncode == 0, expected is not None)

    def commands(self, name):
        calls = map(json.loads, (self.root / 'calls').read_text().splitlines())
        return [args for args in calls if args[0] == name]

    def test_loopback_only_and_repeated_start_reuses_the_container(self):
        self.debug('status', 0)
        self.debug('on', 51828)
        self.debug('on', 51828)
        self.debug('status', 51828)
        run, = self.commands('compose')
        self.assertEqual([run[i+1] for i, arg in enumerate(run) if arg == '-p'], ['127.0.0.1::8000'])
        self.assertNotIn('--service-ports', run)
        self.assertNotIn('--use-aliases', run)
        for value in ('--rm', '--no-deps', 'DEBUG=true', 'DJANGO_PORT=8000', 'ALLOWED_HOSTS=127.0.0.1,localhost'):
            self.assertIn(value, run)
        self.assertIn('--no-frontend-build', run[-1])
        self.assertIn('>/dev/null 2>&1', run[-1])
        self.assertIn('/health/ready/', self.commands('exec')[0][-2])
        self.debug('off', 0)
        self.debug('stop', 0)
        self.assertEqual(self.commands('rm'), [['rm', '-f', 'a' * 64]])

    def test_rejects_nonlocal_or_multiple_host_bindings(self):
        for binding in ('0.0.0.0:51828', '127.0.0.1:51828\n[::]:51828', '127.0.0.1:65536'):
            with self.subTest(binding=binding):
                self.debug('on', BIND=binding)
                self.assertFalse(self.state.exists())
        self.assertFalse(self.commands('exec'))

    def test_failed_readiness_removes_new_container(self):
        self.debug('on', UNHEALTHY='1')
        self.assertTrue(self.commands('exec'))
        self.assertFalse(self.state.exists())
        self.debug('status', 0)

    def test_old_engine_cannot_publish_but_can_stop_debug(self):
        self.debug('on', VERSION='27.5.0')
        self.assertFalse(self.commands('compose'))
        self.debug('on', 51828)
        self.debug('stop', 0, VERSION='27.5.0')
        self.assertFalse(self.state.exists())

    def test_foreign_or_concurrently_started_container_is_not_removed(self):
        self.debug('on', 51828)
        original = self.state.read_text()
        for label in ('io.ancore.debug', 'com.docker.compose.project', 'com.docker.compose.service'):
            with self.subTest(label=label):
                self.state.write_text(original.replace(label + '=', label + '=other-'))
                self.debug('stop', 0)
                self.assertTrue(self.state.exists())
        self.state.unlink()
        self.debug('on', RACE='1')
        self.assertTrue(self.state.exists())
        self.assertFalse(self.commands('rm'))
