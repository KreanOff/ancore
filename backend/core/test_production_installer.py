"""Exercise installation prompts and lifecycle with a controlled Docker CLI."""
import hashlib
import json
import os
import pty
from pathlib import Path
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import termios
import time

from django.conf import settings
from django.test import SimpleTestCase


FAKE_DOCKER = r'''
import hashlib, json, os, pathlib, subprocess, sys
args = sys.argv[1:]
secret_digests = os.getenv('INSTALLER_SECRET_DIGESTS', '').split()
if secret_digests and any(hashlib.sha256(line).hexdigest() in secret_digests
                          for value in os.environb.values() for line in value.splitlines()):
    sys.exit('Sekret trafił do środowiska procesu.')
with open(os.environ['INSTALLER_CALLS'], 'a') as output:
    output.write(json.dumps([pathlib.Path(sys.argv[0]).name, *args]) + '\n')
if pathlib.Path(sys.argv[0]).name == 'ss':
    print(os.getenv('INSTALLER_LISTENERS', ''))
    sys.exit(0)
if pathlib.Path(sys.argv[0]).name == 'docker-compose':
    args.insert(0, 'compose')
if args[0] == 'context':
    print(os.getenv('INSTALLER_ENDPOINT', 'unix:///var/run/docker.sock'))
elif args[0] == 'info':
    if os.getenv('INSTALLER_NO_ACCESS'):
        sys.exit(1)
    print('linux')
elif args[0] == 'run':
    if 'go' in args:
        # Emulate only the output of the Linux compiler container.
        print('TEST: go build', file=sys.stderr)
        cache = next(arg.removesuffix(':/out') for arg in args if arg.endswith(':/out'))
        wizard = pathlib.Path(cache) / 'ancore'
        wizard.write_text('#!/bin/sh\necho "TEST: kreator $2 $3 tag=[${14-missing}]"\nexit 130\n')
        wizard.chmod(0o700)
        sys.exit(0)
    if '--read-domains' not in args:
        print('TEST: konfigurator Docker.', flush=True)
    index = next(index for index, argument in enumerate(args) if argument.endswith('deploy/cli/configure.py'))
    # Docker forwards standard input to the container only with -i.
    sys.exit(subprocess.call([sys.executable, 'deploy/cli/configure.py', *args[index + 1:]],
                             stdin=None if '-i' in args else subprocess.DEVNULL))
elif args[0] == 'port':
    print(os.getenv('INSTALLER_WEB_PORTS', '80/tcp -> 0.0.0.0:8080'))
elif args[0] == 'ps':
    if '-aq' not in args:  # No debug containers in this fixture.
        print(os.getenv('INSTALLER_OTHER_PORTS', ''))
elif args[0] == 'image':
    if args[-1].startswith('golang:'):
        sys.exit(1 if os.getenv('INSTALLER_GO_MISSING') else 0)
    sys.exit(1 if os.getenv('INSTALLER_OFFICE_MISSING') else 0)
elif args[0] == 'pull':
    print('TEST: Pulling from library/golang', flush=True)
    print('TEST: Download complete', file=sys.stderr)
    if os.getenv('INSTALLER_PULL_PID'):
        import time
        marker = pathlib.Path(os.environ['INSTALLER_PULL_PID'])
        marker.write_text(str(os.getpid()))
        # Removing the marker also stops this fake if the interruption test fails.
        deadline = time.monotonic() + 20
        while marker.exists() and time.monotonic() < deadline:
            time.sleep(0.05)
    sys.exit(1 if os.getenv('INSTALLER_PULL_ERROR') else 0)
elif args[0] == 'compose':
    args.pop(0)
    if args[0] == 'version':
        sys.exit(1 if os.getenv('INSTALLER_STANDALONE') else 0)
    if '--env-file' in args and any(key in os.environ for key in os.getenv('INSTALLER_EXPECT_UNSET', '').split()):
        sys.exit('Ustawienia powłoki nadpisują konfigurację Compose.')
    while args[0] in ('--env-file', '-f', '--project-name', '--project-directory'):
        args = args[2:]
    if args[0] == os.getenv('INSTALLER_WAIT_FOR_INTERRUPT'):
        import time
        time.sleep(20)  # Keep the operation in flight until the wizard stops it.
    if args[0] == 'up' and '--help' in args:
        print('--wait-timeout' if not os.getenv('INSTALLER_OLD_COMPOSE') else '--detach')
    elif args[0] == 'ps':
        if '--services' in args:
            # Compose --all/--status also includes the private DEBUG one-off.
            if '--all' in args or '--status' in args or not pathlib.Path('offline').exists():
                print('backend\nweb\nstorage\npostgres\nonlyoffice')
        elif args[-1] == 'web':
            print(os.getenv('INSTALLER_WEB_ID', ''))
        elif args[-1] == 'backend':
            print(os.getenv('INSTALLER_BACKEND_ID', ''))
        else:
            print('backend web storage postgres onlyoffice')
    elif args[0] == 'build':
        print('TEST: Docker build', file=sys.stderr)
        sys.exit(1 if os.getenv('INSTALLER_BUILD_ERROR') else 0)
    elif args[0] == 'up':
        pathlib.Path('offline').unlink(missing_ok=True)
        sys.exit(1 if os.getenv('INSTALLER_START_ERROR') else 0)
    elif args[0] == 'config':
        sys.exit(1 if os.getenv('INSTALLER_CONFIG_ERROR') else 0)
    elif args[0] == 'exec':
        if 'server_admin' in args:
            if args != ['exec', '-T', 'backend', 'python', 'manage.py', 'server_admin']:
                sys.exit('Nieprawidłowe wywołanie panelu.')
            request = json.load(sys.stdin)
            action = request['action']
            if action in ('create', 'password'):
                password = request.pop('password')
                if not password or password != request.pop('confirmation'):
                    sys.exit('Brak zgodnych haseł na stdin.')
                if any(password in value for value in [*args, *os.environ.values()]):
                    sys.exit('Hasło poza stdin.')
                if secret_digests and hashlib.sha256(password.encode()).hexdigest() not in secret_digests:
                    sys.exit('Zmienione hasło na stdin.')
            # Record only non-sensitive fields, even if a request is malformed.
            events = pathlib.Path(os.environ['INSTALLER_ADMIN_INPUT'])
            with events.open('a') as log:
                log.write(json.dumps({key: request[key] for key in ('action', 'id', 'enabled') if key in request}) + '\n')
            state = {'ok': True, 'registration': True, 'admin_site': True, 'debug': False,
                     'admins': [{'id': 1, 'email': 'admin@example.test', 'username': 'admin',
                                 'name': 'Anna Nowak', 'active': True}]}
            for event in map(json.loads, events.read_text().splitlines()):
                if event['action'] in ('registration', 'admin_site'):
                    state[event['action']] = event['enabled']
            print(json.dumps(state))
        elif 'ensure_admin' in args:
            if '--check-only' in args:
                sys.exit(0 if os.getenv('INSTALLER_EXISTING_ADMIN') else 1)
            if '--from-stdin' in args:
                pathlib.Path(os.environ['INSTALLER_ADMIN_INPUT']).write_text(sys.stdin.read())
            if os.getenv('INSTALLER_ADMIN_ERROR'):
                sys.exit(1)
            print('TEST: administrator jest gotowy.')
    elif args[0] in ('stop', 'logs', 'pull'):
        pass
    else:
        raise RuntimeError(args)
else:
    raise RuntimeError(args)
'''


def secret_digests(*values):
    return ' '.join(hashlib.sha256(value.encode()).hexdigest() for value in values if value)


class ProductionInstallerTests(SimpleTestCase):
    password = 'Ancore-install!57-private-credential'
    admin_fields = 'admin@example.test\nancore-admin\nAnna\nNowak\n'
    # In page order, matching the private --services-stdin payload.
    manual_services = {
        'SECRET_KEY': 'Ancore-test#Django$1' * 3,
        'DJANGO_PORT': '8123',
        'WEB_WORKERS': '3',
        'WEB_THREADS': '7',
        'POSTGRES_DB': 'ancore_test',
        'POSTGRES_PORT': '5544',
        'POSTGRES_USER': 'ancore_app',
        'POSTGRES_PASSWORD': 'Application$Test!93',
        'POSTGRES_ADMIN_USER': 'ancore_owner',
        'POSTGRES_ADMIN_PASSWORD': 'Postgres-test!42',
        'ONLYOFFICE_JWT_SECRET': 'Office-jwt$Test9' * 2,
        'ONLYOFFICE_CALLBACK_PORT': '8199',
        'ONLYOFFICE_SHM_MB': '512',
        'ONLYOFFICE_TAG': '10.0.1',
    }
    service_secrets = ('SECRET_KEY', 'POSTGRES_PASSWORD', 'POSTGRES_ADMIN_PASSWORD', 'ONLYOFFICE_JWT_SECRET')

    def admin_answers(self, password=None):
        password = self.password if password is None else password
        return self.admin_fields + password + '\n' + password + '\n'

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='ancore-installer-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name) / 'repo with spaces'
        self.root.mkdir()
        for name in ('ancore-install.sh', 'deploy/cli/runtime.sh', 'deploy/cli/setup.sh', 'deploy/cli/bootstrap.sh',
                     'deploy/cli/update.sh', 'deploy/cli/debug.sh', 'deploy/cli/configure.py', 'deploy/compose.yaml',
                     'scripts/start_office.sh', 'scripts/office/start.sh'):
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(settings.BASE_DIR / name, target)
        shutil.copytree(settings.BASE_DIR / 'deploy/cli/tui', self.root / 'deploy/cli/tui')
        self.bin = Path(temporary.name) / 'bin'
        self.bin.mkdir()
        for name in ('docker', 'docker-compose', 'ss'):
            script = self.bin / name
            script.write_text(f'#!{sys.executable}\n' + FAKE_DOCKER)
            script.chmod(0o700)
        self.calls = Path(temporary.name) / 'calls.jsonl'
        self.admin_input = Path(temporary.name) / 'admin-input.txt'
        self.environment = {key: value for key, value in os.environ.items()
                            if not key.startswith(('DOCKER_', 'INSTALLER_', 'ANCORE_', 'GIT_'))}
        self.environment.update(PATH=str(self.bin) + os.pathsep + os.environ['PATH'],
                                INSTALLER_CALLS=str(self.calls), INSTALLER_ADMIN_INPUT=str(self.admin_input),
                                GIT_CONFIG_GLOBAL=str(self.bin / 'gitconfig'), GIT_CONFIG_NOSYSTEM='1')

    def run_script(self, *arguments, answers='', **environment):
        return subprocess.run(['sh', str(self.root / 'ancore-install.sh'), *arguments],
                              input=answers, capture_output=True, text=True,
                              env={**self.environment, **environment}, cwd=self.bin, timeout=30)

    def start_terminal(self, *arguments, columns=100, rows=32, **environment):
        wizard = '--plain' not in arguments and not environment.get('INSTALLER_NO_ACCESS')
        if wizard and environment.get('TERM') != 'dumb' and not shutil.which('go', path=self.environment['PATH']):
            self.skipTest('Test kreatora Bubble Tea wymaga lokalnego kompilatora Go.')
        master, slave = pty.openpty()
        self.addCleanup(os.close, slave)
        self.addCleanup(os.close, master)
        termios.tcsetwinsize(slave, (rows, columns))
        process = subprocess.Popen(
            ['sh', str(self.root / 'ancore-install.sh'), *arguments], stdin=slave, stdout=slave, stderr=slave,
            env={**self.environment, 'TERM': 'xterm-256color', 'NO_COLOR': '', **environment}, cwd=self.bin,
        )

        def cleanup():
            if process.poll() is None:
                process.kill()
            self.terminal_exit(process)

        self.addCleanup(cleanup)
        self.terminal_output = b''
        self.terminal_offset = 0
        self.terminal_master = master
        self.terminal_process = process
        return process, master, slave

    def terminal_exit(self, process):
        deadline = time.monotonic() + 10
        while process.poll() is None and time.monotonic() < deadline:
            # Drain final output while waiting: closing a PTY can wait for it.
            if select.select([self.terminal_master], [], [], 0.01)[0]:
                try:
                    self.terminal_output += os.read(self.terminal_master, 65536)
                except OSError:
                    pass
        self.assertIsNotNone(process.returncode, 'Instalator nie zakończył pracy w terminalu.')
        return process.returncode

    def terminal_until(self, master, text):
        expected = text.encode()
        start = self.terminal_offset
        # A cold build of the Go UI can take longer than subsequent redraws.
        deadline = time.monotonic() + (90 if start == 0 else 10)
        while (position := self.terminal_output.find(expected, start)) == -1:
            ready = select.select([master], [], [], 0.1)[0]
            if time.monotonic() >= deadline or (not ready and self.terminal_process.poll() is not None):
                self.fail(f'Brak komunikatu {text!r}: {self.terminal_output.decode(errors="replace")}')
            if ready:
                self.terminal_output += os.read(master, 65536)
        self.terminal_offset = position + len(expected)

    def terminal_profile(self, master, *, wizard=False):
        self.terminal_until(master, 'Adres IP serwera')
        if wizard:
            self.terminal_until(master, 'Port HTTP')
        os.write(master, b'192.0.2.10\r\r')
        if wizard:
            # Every field must already be on the page before we start typing.
            for label in ('E-mail administratora', 'Nazwa administratora', 'Imię administratora',
                          'Nazwisko administratora', 'Hasło administratora', 'Powtórz hasło'):
                self.terminal_until(master, label)
        os.write(master, self.admin_fields.replace('\n', '\r').encode())

    def terminal_password_prompt(self, master, slave, label):
        self.terminal_until(master, label)
        deadline = time.monotonic() + 3
        while termios.tcgetattr(slave)[3] & termios.ECHO and time.monotonic() < deadline:
            time.sleep(0.01)
        self.assertFalse(termios.tcgetattr(slave)[3] & termios.ECHO)

    def terminal_credentials(self, master, slave, *, wizard):
        self.terminal_profile(master, wizard=wizard)
        if wizard:
            self.terminal_password_prompt(master, slave, 'Minimum 8 znaków')
            os.write(master, (self.password + '\r').encode() * 2)
        else:
            for label in ('Hasło administratora', 'Powtórz hasło'):
                self.terminal_password_prompt(master, slave, label)
                os.write(master, (self.password + '\r').encode())

    def terminal_review(self, master, slave, services=None):
        self.terminal_credentials(master, slave, wizard=True)
        # Wait for each page separately so a fast paste cannot bypass a missing page.
        values = [services.get(key, '') if services else '' for key in self.manual_services]
        for label, page in (('SECRET_KEY', values[:4]), ('Nazwa bazy', values[4:10]),
                            ('ONLYOFFICE_JWT_SECRET', values[10:])):
            self.terminal_password_prompt(master, slave, label)
            if label == 'SECRET_KEY' and page[0]:
                os.write(master, page[0].encode())
                self.terminal_until(master, '••••')
                page[0] = ''
            os.write(master, ('\r'.join(page) + '\r').encode())
        self.terminal_until(master, 'Rozpocznij instalację')

    def assert_service_setup(self, expected):
        run, = self.commands('run')
        self.assertIn('-i', run)
        self.assertIn('--services-stdin', run)
        self.assertEqual(self.admin_input.read_text(), self.admin_fields + self.password + '\n')
        config = self.config()
        calls = self.calls.read_text()
        self.assertNotIn(self.password.encode(), self.terminal_output)
        self.assertNotIn(self.password, calls)
        for key, supplied in expected.items():
            if key == 'ONLYOFFICE_TAG':
                self.assertEqual(config['ONLYOFFICE_IMAGE'], f"'onlyoffice/documentserver:{supplied}'")
                continue
            saved = config[key].strip("'")
            if supplied:
                self.assertEqual(saved, supplied, key)
            else:
                self.assertIn(key, self.service_secrets)
                self.assertRegex(saved, r'^[0-9a-f]{96}$')
            if key in self.service_secrets:
                self.assertNotIn(saved.encode(), self.terminal_output)
                self.assertNotIn(saved, calls)

    def assert_terminal_restored(self, slave, original):
        state = termios.tcgetattr(slave)
        # macOS sets the transient PENDIN flag when switching back to canonical mode.
        state[3] &= ~getattr(termios, 'PENDIN', 0)
        self.assertEqual(state, original)

    def config(self):
        path = self.root / 'deploy/.env'
        return dict(line.split('=', 1) for line in path.read_text().splitlines() if '=' in line)

    def recorded_calls(self):
        return [json.loads(line) for line in self.calls.read_text().splitlines()] if self.calls.exists() else []

    def commands(self, action):
        return [call for call in self.recorded_calls() if action in call and '--help' not in call]

    def interrupt_compose(self, process, master, slave, original, action, message):
        # A visible spinner can precede the actual call to the Compose CLI.
        deadline = time.monotonic() + 5
        while not self.commands(action) and time.monotonic() < deadline:
            time.sleep(0.02)
        self.assertEqual(len(self.commands(action)), 1)
        os.write(master, b'\x03')
        self.assertEqual(self.terminal_exit(process), 130)
        self.assert_terminal_restored(slave, original)
        self.assertIn(message.encode(), self.terminal_output)
        self.assertNotIn(b'TEST:', self.terminal_output)
        self.assertFalse(self.commands('up'))

    def prepare(self):
        result = self.run_script('install', answers='192.0.2.10\n\n' + self.admin_answers())
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.environment.update(INSTALLER_BACKEND_ID='own-backend', INSTALLER_EXISTING_ADMIN='1')
        self.calls.write_text('')
        self.admin_input.unlink()

    def git(self, *arguments, cwd=None):
        result = subprocess.run(['git', *arguments], cwd=cwd or self.root,
                                env=self.environment, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return result.stdout.strip()

    def prepare_git_update(self):
        self.prepare()
        # All Git configuration and repositories belong to this temporary fixture.
        # URL rewriting exercises the public GitHub syntax without network access.
        self.environment = {key: value for key, value in self.environment.items()
                            if not key.startswith('GIT_')}
        self.environment.update(GIT_CONFIG_GLOBAL=str(self.bin / 'gitconfig'),
                                GIT_CONFIG_NOSYSTEM='1', GIT_TERMINAL_PROMPT='0',
                                GIT_ALLOW_PROTOCOL='file')
        self.git('config', '--global', 'user.name', 'Installer Test')
        self.git('config', '--global', 'user.email', 'installer@example.test')
        self.git('config', '--global', 'commit.gpgsign', 'false')
        shutil.copyfile(settings.BASE_DIR / '.gitignore', self.root / '.gitignore')
        for name in ('deploy/Dockerfile', 'manage.py', 'backend/ancore/settings.py'):
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('# Installer Git fixture\n')
        (self.root / 'version.txt').write_text('original\n')
        (self.root / 'obsolete.txt').write_text('Remove in the next release.\n')
        self.git('init', '--initial-branch=main')
        self.git('add', '.')
        self.git('commit', '-m', 'Initial installation')
        self.initial_revision = self.git('rev-parse', 'HEAD')
        self.original_origin = 'https://github.com/original/ancore.git'
        self.git('remote', 'add', 'origin', self.original_origin)
        self.source = self.root.parent / 'source with spaces'
        self.git('clone', str(self.root), str(self.source))
        self.github_url = 'https://github.com/installer-test/ancore.git'
        for address in (self.github_url, 'git@github.com:installer-test/ancore.git'):
            self.git('config', '--global', '--add', f'url.{self.source}.insteadOf', address)

    def commit_source(self, message='Next release'):
        self.git('add', '--all', cwd=self.source)
        self.git('commit', '-m', message, cwd=self.source)
        return self.git('rev-parse', 'HEAD', cwd=self.source)

    def assert_update_rejected(self, *arguments):
        before = self.git('rev-parse', 'HEAD')
        configuration = (self.root / 'deploy/.env').read_bytes()
        self.calls.write_text('')
        result = self.run_script('control', 'update', *arguments)
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.git('rev-parse', 'HEAD'), before)
        self.assertEqual((self.root / 'deploy/.env').read_bytes(), configuration)
        for action in ('build', 'up', 'stop', 'down', 'volume', 'exec'):
            self.assertFalse(self.commands(action), action)
        self.assertNotIn('Usługi Ancore są gotowe.', result.stdout)
        return result

    def test_install_configures_ip_port_and_prepares_admin_after_start(self):
        result = self.run_script('install', answers='192.0.2.10\n8087\n' + self.admin_answers(), TERM='xterm-256color')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertNotIn('\x1b', result.stdout)
        self.assertNotIn('Rozpocznij instalację', result.stdout)
        self.assertNotIn('Wpisać własne klucze i hasła?', result.stdout)
        self.assertEqual(self.config()['ANCORE_PUBLIC_URL'], "'http://192.0.2.10:8087'")
        self.assertEqual(self.config()['ANCORE_HOST'], "'192.0.2.10'")
        self.assertEqual(self.config()['ANCORE_HTTP_PORT'], "'8087'")
        self.assertEqual(len(self.commands('build')), 1)
        build = self.commands('build')[0]
        self.assertEqual({value for value in build[build.index('build') + 1:] if not value.startswith('-')},
                         {'web', 'backend', 'storage', 'postgres'})
        self.assertEqual(len(self.commands('up')), 1)
        self.assertIn('--wait', self.commands('up')[0])
        self.assertIn('--no-build', self.commands('up')[0])
        self.assertIn('--remove-orphans', self.commands('up')[0])
        self.assertIn('http://192.0.2.10:8087', result.stdout)
        self.assertEqual(len(self.commands('exec')), 1)
        admin = self.commands('exec')[0]
        self.assertEqual(admin[-5:], ['backend', 'python', 'manage.py', 'ensure_admin', '--from-stdin'])
        self.assertIn('-T', admin)
        self.assertEqual(self.admin_input.read_text(), self.admin_fields + self.password + '\n')
        self.assertLess(result.stdout.index('ANCORE'), result.stdout.index('Adres IP serwera'))
        self.assertLess(result.stdout.index('Powtórz hasło'), result.stdout.index('TEST: konfigurator Docker.'))
        self.assertNotIn(self.password, result.stdout + result.stderr + self.calls.read_text()
                         + (self.root / 'deploy/.env').read_text())
        calls = self.recorded_calls()
        self.assertLess(calls.index(build), calls.index(self.commands('up')[0]))
        self.assertLess(calls.index(self.commands('up')[0]), calls.index(admin))
        self.assertLess(result.stdout.index('TEST: administrator jest gotowy.'),
                        result.stdout.index('Usługi Ancore są gotowe.'))
        self.assertFalse(self.commands('stop'))
        self.assertEqual((self.root / 'deploy/.env').stat().st_mode & 0o777, 0o600)
        for key in ('SECRET_KEY', 'POSTGRES_PASSWORD', 'POSTGRES_ADMIN_PASSWORD', 'ONLYOFFICE_JWT_SECRET'):
            self.assertNotIn(self.config()[key].strip("'"), result.stdout + result.stderr)

    def test_plain_install_collects_answers_upfront_and_pulls_missing_office(self):
        result = self.run_script('install', '--plain', answers='192.0.2.10\n\n' + self.admin_answers(),
                                 INSTALLER_OFFICE_MISSING='1')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.config()['ANCORE_HTTP_PORT'], "'8080'")
        self.assertEqual(self.commands('pull')[0][-1], 'onlyoffice')
        self.assertIn('--rm', self.commands('run')[0])
        self.assertEqual(self.commands('exec')[0][-1], '--from-stdin')

    def test_repeated_install_preserves_secrets_project_and_saved_defaults(self):
        self.prepare()
        before = (self.root / 'deploy/.env').read_bytes()
        repeated = self.run_script('install', answers='\n\n')
        self.assertEqual(repeated.returncode, 0, repeated.stdout + repeated.stderr)
        self.assertEqual((self.root / 'deploy/.env').read_bytes(), before)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(self.commands('exec')[0][-1], '--check-only')
        self.assertNotIn('Hasło administratora', repeated.stdout)
        self.assertFalse(self.admin_input.exists())

    def test_stopped_or_missing_administrator_is_collected_before_reinstallation(self):
        self.prepare()
        before = (self.root / 'deploy/.env').read_bytes()
        for environment in ({'INSTALLER_BACKEND_ID': ''}, {'INSTALLER_EXISTING_ADMIN': ''}):
            with self.subTest(environment=environment):
                self.calls.write_text('')
                result = self.run_script('install', answers='\n\n' + self.admin_answers(), **environment)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertEqual((self.root / 'deploy/.env').read_bytes(), before)
                self.assertEqual(self.admin_input.read_text(), self.admin_fields + self.password + '\n')
                self.assertLess(result.stdout.index('Powtórz hasło'),
                                result.stdout.index('TEST: konfigurator Docker.'))

    def test_password_mismatch_reprompts_and_preserves_literal_special_characters(self):
        password = '  S3cure!$(touch should-not-exist)`false`\\quoted\'"  '
        answers = ('192.0.2.10\n\n' + self.admin_fields + self.password + '\nwrong-confirmation\n'
                   + password + '\n' + password + '\n')
        result = self.run_script('install', answers=answers, INSTALLER_SECRET_DIGESTS=secret_digests(password))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.admin_input.read_text(), self.admin_fields + password + '\n')
        self.assertEqual(result.stdout.count('Hasło administratora'), 2)
        self.assertFalse((self.root / 'should-not-exist').exists())
        self.assertNotIn(password, result.stdout + result.stderr + self.calls.read_text())
        for path in self.root.rglob('*'):
            if path.is_file():
                self.assertNotIn(password.encode(), path.read_bytes())

    def test_eof_during_credentials_never_downloads_builds_or_writes_configuration(self):
        for suffix in ('', 'admin@example.test\n', self.admin_fields,
                       self.admin_fields + self.password + '\n'):
            with self.subTest(suffix=suffix):
                self.calls.unlink(missing_ok=True)
                result = self.run_script('install', answers='192.0.2.10\n\n' + suffix)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(self.commands('run'))
                self.assertFalse(self.commands('build'))
                self.assertFalse(self.commands('up'))
                self.assertFalse((self.root / 'deploy/.env').exists())
                self.assertNotIn(self.password, result.stdout + result.stderr)

    def test_invalid_name_and_blank_profile_fields_reprompt_before_downloading(self):
        answers = (' 192.0.2.10 \n 8080 \n admin@example.test \ninvalid name\nancore-admin\n'
                   '   \n Anna \n\t\n Nowak \n' + self.password + '\n' + self.password + '\n')
        result = self.run_script('install', answers=answers)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.admin_input.read_text(), self.admin_fields + self.password + '\n')
        for label in ('Nazwa administratora', 'Imię administratora', 'Nazwisko administratora'):
            self.assertEqual(result.stdout.count(label), 2)
        self.assertLess(result.stdout.index('Powtórz hasło'), result.stdout.index('TEST: konfigurator Docker.'))

    def test_terminal_wizard_confirms_before_configuration_and_restores_echo(self):
        process, master, slave = self.start_terminal('install', INSTALLER_SECRET_DIGESTS=secret_digests(self.password))
        original = termios.tcgetattr(slave)
        self.terminal_review(master, slave)
        self.assertFalse(self.commands('run'))
        self.assertFalse((self.root / 'deploy/.env').exists())
        before_install = len(self.terminal_output)
        os.write(master, b'\r')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        progress = self.terminal_output[before_install:]
        self.assertIn('░'.encode(), progress)
        self.assertIn('█'.encode(), progress)
        self.assertNotIn(b'TEST:', progress)
        self.assert_terminal_restored(slave, original)
        self.assert_service_setup({
            **dict.fromkeys(self.service_secrets, ''), 'DJANGO_PORT': '8000', 'WEB_WORKERS': '2', 'WEB_THREADS': '4',
            'POSTGRES_DB': 'ancore', 'POSTGRES_PORT': '5432', 'POSTGRES_USER': 'ancore',
            'POSTGRES_ADMIN_USER': 'postgres', 'ONLYOFFICE_CALLBACK_PORT': '8081',
            'ONLYOFFICE_SHM_MB': '256', 'ONLYOFFICE_TAG': '10.0',
        })
        self.assertNotIn(self.password, (self.root / 'deploy/.env').read_text())

    def test_terminal_wizard_back_and_next_preserve_drafts_without_starting(self):
        back, next_page = b'\x1b[5~', b'\x1bOQ'  # Page Up, F2
        process, master, slave = self.start_terminal('install')
        original = termios.tcgetattr(slave)
        self.terminal_profile(master, wizard=True)
        self.terminal_password_prompt(master, slave, 'Minimum 8 znaków')
        os.write(master, self.password.encode())
        self.terminal_until(master, '••••')

        # Leave the confirmation blank. Going back must not validate or drop the draft.
        os.write(master, back)
        self.terminal_until(master, 'Adres IP serwera')
        os.write(master, next_page)
        self.terminal_until(master, 'E-mail administratora')
        self.terminal_until(master, '••••')
        os.write(master, b'\t' * 5 + self.password.encode() + next_page)
        self.terminal_until(master, 'SECRET_KEY')
        os.write(master, next_page)
        self.terminal_until(master, 'Nazwa bazy')
        os.write(master, next_page)
        self.terminal_password_prompt(master, slave, 'ONLYOFFICE_JWT_SECRET')
        jwt = self.manual_services['ONLYOFFICE_JWT_SECRET'].encode()
        os.write(master, jwt + next_page)
        self.terminal_until(master, 'Rozpocznij instalację')

        # F2 on the review must never launch the installer.
        os.write(master, next_page + back)
        self.terminal_until(master, 'ONLYOFFICE_JWT_SECRET')
        self.terminal_until(master, '••••')
        os.write(master, next_page)
        self.terminal_until(master, 'Rozpocznij instalację')
        os.write(master, b'q')
        self.assertEqual(self.terminal_exit(process), 130)
        self.assert_terminal_restored(slave, original)
        self.assertNotIn(self.password.encode(), self.terminal_output)
        self.assertNotIn(jwt, self.terminal_output)
        self.assertFalse((self.root / 'deploy/.env').exists())
        self.assertFalse(self.commands('run'))
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_terminal_wizard_mixes_masked_secrets_with_generated_values_over_stdin(self):
        services = dict(self.manual_services, POSTGRES_PASSWORD='', WEB_THREADS='', ONLYOFFICE_SHM_MB='')
        process, master, slave = self.start_terminal(
            'install', INSTALLER_SECRET_DIGESTS=secret_digests(
                self.password, *(services[key] for key in self.service_secrets)))
        original = termios.tcgetattr(slave)
        self.terminal_review(master, slave, services)
        self.assertFalse(self.commands('run'))
        self.assertFalse((self.root / 'deploy/.env').exists())
        os.write(master, b'\r')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assert_service_setup(dict(services, WEB_THREADS='4', ONLYOFFICE_SHM_MB='256'))

    def test_terminal_wizard_preserves_legacy_secrets_even_without_running_admin(self):
        self.prepare()
        path = self.root / 'deploy/.env'
        before = path.read_bytes()
        path.rename(path.with_name('.env.production'))
        process, master, slave = self.start_terminal('install', INSTALLER_BACKEND_ID='')
        self.terminal_credentials(master, slave, wizard=True)
        self.terminal_until(master, 'Rozpocznij instalację')
        self.assertNotIn(b'SECRET_KEY', self.terminal_output)
        os.write(master, b'\r')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assertIn('--runtime-stdin', self.commands('run')[0])
        self.assertEqual(self.admin_input.read_text(), self.admin_fields + self.password + '\n')
        self.assertEqual(path.read_bytes(), before)

    def test_terminal_wizard_edits_only_runtime_settings_on_existing_installation(self):
        self.prepare()
        before = self.config()
        process, master, slave = self.start_terminal('install')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Adres IP serwera')
        os.write(master, b'\r\r')
        self.terminal_until(master, 'Rozpocznij instalację')
        pages = (
            ('Port Django', ('DJANGO_PORT', 'WEB_WORKERS', 'WEB_THREADS')),
            ('Port PostgreSQL', ('POSTGRES_PORT',)),
            ('Port zwrotny', ('ONLYOFFICE_CALLBACK_PORT', 'ONLYOFFICE_SHM_MB', 'ONLYOFFICE_TAG')),
        )
        expected = before.copy()
        for index, (label, keys) in enumerate(pages, start=2):
            # With an existing admin the first two actions are Start and Edit server.
            os.write(master, b'\x1b[B' * index + b'\r')
            self.terminal_until(master, label)
            for key in keys:
                value = self.manual_services[key]
                os.write(master, b'\x15' + value.encode() + b'\r')
                if key == 'ONLYOFFICE_TAG':
                    expected['ONLYOFFICE_IMAGE'] = f"'onlyoffice/documentserver:{value}'"
                else:
                    expected[key] = f"'{value}'"
            self.terminal_until(master, 'Rozpocznij instalację')
        self.assertEqual(self.config(), before)
        self.assertFalse(self.commands('run'))
        os.write(master, b'\r')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        run, = self.commands('run')
        self.assertIn('--runtime-stdin', run)
        self.assertIn('-i', run)
        self.assertEqual(self.config(), expected)
        self.assertFalse(self.admin_input.exists())
        for key in self.service_secrets:
            self.assertNotIn(before[key].strip("'").encode(), self.terminal_output)

    def start_linux_compiler(self, *arguments, **environment):
        for name, body in [('uname', 'echo Linux'), ('go', 'echo "TEST: local Go" >&2\nexit 1')]:
            stub = self.bin / name
            stub.write_text('#!/bin/sh\n' + body + '\n')
            stub.chmod(0o700)
        return self.start_terminal(*(arguments or ('install',)), INSTALLER_GO_MISSING='1', **environment)

    def test_terminal_linux_compiler_uses_only_wizard_sources_and_cache(self):
        process, master, _ = self.start_linux_compiler(COLORTERM='')
        self.terminal_until(master, 'Sprawdzanie Dockera')
        self.terminal_until(master, 'Pobieranie Go')
        self.terminal_until(master, 'Kompilacja kreatora')
        self.terminal_until(master, 'TEST: kreator 8080 0')
        self.assertEqual(self.terminal_exit(process), 130)
        before_wizard = self.terminal_output.split(b'TEST: kreator')[0]
        self.assertIn(b'\x1b[38;5;154m', before_wizard)
        self.assertIn(b'INSTALATOR SERWERA', before_wizard)
        self.assertIn('░'.encode(), before_wizard)
        self.assertIn('▒'.encode(), before_wizard)
        self.assertNotIn(b'TEST:', before_wizard)
        pull, = self.commands('pull')
        self.assertIn('golang:1.26.12-bookworm', pull)
        compiler, = self.commands('run')
        mounts = [compiler[i + 1] for i, arg in enumerate(compiler) if arg == '--volume']
        self.assertEqual(mounts, [f'{self.root.resolve()}/deploy/cli/tui:/src:ro',
                                  f'{self.root.resolve()}/.cache/installer:/out'])
        self.assertNotIn('docker.sock', ' '.join(compiler))
        self.assertFalse((self.root / 'deploy/.env').exists())

    def test_terminal_preflight_keeps_pinned_office_image_and_ignores_host_overrides(self):
        self.prepare()
        path = self.root / 'deploy/.env'
        image = 'onlyoffice/documentserver:10.0@sha256:' + 'a' * 64
        path.write_text(path.read_text().replace('onlyoffice/documentserver:10.0', image))
        process, master, _ = self.start_linux_compiler(
            POSTGRES_PORT='invalid', ONLYOFFICE_SHM_MB='invalid', SECRET_KEY='inherited',
            INSTALLER_EXPECT_UNSET='POSTGRES_PORT ONLYOFFICE_SHM_MB SECRET_KEY',
        )
        # The existing admin is detected and the wizard receives an empty tag.
        self.terminal_until(master, 'TEST: kreator 8080 1 tag=[]')
        self.assertEqual(self.terminal_exit(process), 130)
        self.assertNotIn(image.encode(), self.terminal_output)
        answers = '192.0.2.10\n8080\n0\n' + '\n' * 7
        result = self.run_script('install', '--from-ui', answers=answers)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.config()['ONLYOFFICE_IMAGE'], f"'{image}'")
        self.assertIn(['docker', 'image', 'inspect', image], self.recorded_calls())

    def test_terminal_preflight_shows_docker_error_and_restores_settings(self):
        process, master, slave = self.start_terminal('install', INSTALLER_NO_ACCESS='1')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Sprawdzanie Dockera')
        self.terminal_until(master, 'Brak dostępu do Dockera')
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertFalse(self.commands('pull'))
        self.assertFalse(self.commands('run'))

    def test_terminal_failed_go_download_shows_error_without_raw_logs(self):
        process, master, slave = self.start_linux_compiler(INSTALLER_PULL_ERROR='1')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Nie udało się pobrać')
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertNotIn(b'TEST:', self.terminal_output)
        self.assertFalse(self.commands('run'))
        self.assertFalse((self.root / 'deploy/.env').exists())

    def test_terminal_interruption_stops_go_download_and_restores_settings(self):
        marker = self.bin / 'pull.pid'
        self.addCleanup(marker.unlink, missing_ok=True)
        process, master, slave = self.start_linux_compiler(
            INSTALLER_PULL_PID=str(marker), columns=106, COLORTERM='truecolor')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Pobieranie Go')
        self.assertIn(b'\x1b[38;2;192;252;22m', self.terminal_output)
        self.assertIn(b'INSTALATOR SERWERA', self.terminal_output)
        deadline = time.monotonic() + 5
        while (not marker.exists() or not marker.stat().st_size) and time.monotonic() < deadline:
            time.sleep(0.01)
        pid = int(marker.read_text())
        termios.tcsetwinsize(slave, (14, 32))
        process.send_signal(signal.SIGWINCH)
        self.terminal_until(master, 'Instalator serwera')
        self.terminal_until(master, 'Pobieranie Go')
        self.terminal_until(master, '▒')
        self.terminal_until(master, '▒')
        process.send_signal(signal.SIGTERM)
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        with self.assertRaises(ProcessLookupError):
            os.kill(pid, 0)
        self.assertFalse(self.commands('run'))
        self.assertFalse((self.root / 'deploy/.env').exists())

    def test_terminal_wizard_aborts_when_interrupted_while_typing_password(self):
        process, master, slave = self.start_terminal('install')
        original = termios.tcgetattr(slave)
        self.terminal_profile(master, wizard=True)
        self.terminal_password_prompt(master, slave, 'Minimum 8 znaków')
        process.send_signal(signal.SIGTERM)
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertFalse(self.commands('run'))
        self.assertFalse((self.root / 'deploy/.env').exists())

    def test_wizard_input_rejects_missing_credentials_before_configuration(self):
        # A fresh configuration starts with a flag and fourteen service fields.
        generated = '1\n' + '\n' * 14
        for suffix in ('', '1\n\n', generated, generated + self.admin_fields, generated + self.admin_fields + 'short\n'):
            with self.subTest(suffix=suffix):
                result = self.run_script('install', '--from-ui', answers='192.0.2.10\n8080\n' + suffix)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(self.commands('run'))
                self.assertFalse((self.root / 'deploy/.env').exists())

    def test_wizard_refuses_to_replace_configuration_created_after_review(self):
        self.prepare()
        path = self.root / 'deploy/.env'
        before = path.read_bytes()
        answers = '192.0.2.20\n8090\n1\n' + '\n'.join(self.manual_services.values()) + '\n'
        result = self.run_script('install', '--from-ui', answers=answers + self.admin_fields + self.password + '\n')
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.commands('run'))
        self.assertEqual(path.read_bytes(), before)

    def test_terminal_plain_flag_skips_wizard_in_an_interactive_session(self):
        self.prepare()
        process, master, _ = self.start_terminal('install', '--plain')
        self.terminal_until(master, 'Adres IP serwera')
        os.write(master, b'\r\r')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assertNotIn('Rozpocznij instalację'.encode(), self.terminal_output)
        self.assertNotIn('Dostosować ustawienia usług?'.encode(), self.terminal_output)
        self.assertFalse((self.root / '.cache/installer').exists())

    def test_terminal_plain_flag_hides_manual_secrets_and_restores_echo(self):
        secrets = [self.manual_services[key] for key in self.service_secrets]
        process, master, slave = self.start_terminal(
            'install', '--plain', INSTALLER_SECRET_DIGESTS=secret_digests(self.password, *secrets))
        original = termios.tcgetattr(slave)
        self.terminal_credentials(master, slave, wizard=False)
        self.terminal_until(master, 'Dostosować ustawienia usług?')
        os.write(master, b't\r')
        self.terminal_password_prompt(master, slave, 'SECRET_KEY')
        os.write(master, b'too-short-secret\r')
        prompts = (
            'SECRET_KEY', 'Port Django', 'Procesy', 'Wątki',
            'Nazwa bazy', 'Port PostgreSQL', 'Użytkownik aplikacji', 'POSTGRES_PASSWORD',
            'Administrator bazy', 'POSTGRES_ADMIN_PASSWORD', 'ONLYOFFICE_JWT_SECRET',
            'Port zwrotny', 'Pamięć współdz. (MB)', 'Wersja ONLYOFFICE',
        )
        for label, value in zip(prompts, self.manual_services.values(), strict=True):
            if label in self.service_secrets:
                self.terminal_password_prompt(master, slave, label)
            else:
                self.terminal_until(master, label)
            os.write(master, (value + '\r').encode())
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertNotIn(b'too-short-secret', self.terminal_output)
        self.assert_service_setup(self.manual_services)

    def test_terminal_edits_server_and_profile_before_one_installation(self):
        process, master, slave = self.start_terminal('install')
        self.terminal_review(master, slave)
        os.write(master, b'\x1b[B\r')
        self.terminal_until(master, 'Adres IP serwera')
        os.write(master, b'\r\x1508087\r')  # Keep IP, clear the port with Ctrl+U.
        self.terminal_until(master, 'Rozpocznij instalację')
        os.write(master, b'\x1b[B\x1b[B\r')
        self.terminal_until(master, 'E-mail administratora')
        os.write(master, b'\x15updated@example.test\r\r\r\r')
        self.terminal_until(master, 'Rozpocznij instalację')
        self.assertFalse(self.commands('run'))
        os.write(master, b'\r')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assertEqual(len(self.commands('run')), 1)
        self.assertEqual(self.config()['ANCORE_PUBLIC_URL'], "'http://192.0.2.10:8087'")
        profile = self.admin_fields.replace('admin@example.test', 'updated@example.test')
        self.assertEqual(self.admin_input.read_text(), profile + self.password + '\n')
        self.assertNotIn(self.password.encode(), self.terminal_output)

    def test_terminal_cancels_reinstallation_in_narrow_monochrome_window(self):
        self.prepare()
        path = self.root / 'deploy/.env'
        before = path.read_bytes()
        process, master, slave = self.start_terminal('install', columns=42, NO_COLOR='1')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Adres IP serwera')
        os.write(master, b'\r\x158087\r')
        self.terminal_until(master, 'Rozpocznij instalację')
        os.write(master, b'q')
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertNotIn('██'.encode(), self.terminal_output.split('Przygotowanie kreatora'.encode())[0])
        self.assertIn('› Rozpocznij instalację'.encode(), self.terminal_output)
        self.assertNotRegex(self.terminal_output, rb'\x1b\[(?:\d+;)*(?:[34][0-8]|9[0-7]|10[0-7])(?:;\d+)*m')
        self.assertNotIn('Hasło administratora'.encode(), self.terminal_output)
        self.assertNotIn(b'SECRET_KEY', self.terminal_output)
        self.assertNotIn(b'Edytuj konto', self.terminal_output)
        self.assertEqual(path.read_bytes(), before)
        self.assertFalse(self.commands('run'))
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_terminal_build_error_restores_settings_and_stops_before_start(self):
        process, master, slave = self.start_terminal('install', INSTALLER_BUILD_ERROR='1')
        original = termios.tcgetattr(slave)
        self.terminal_review(master, slave)
        os.write(master, b'\r')
        self.terminal_until(master, 'Błąd instalacji')
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertTrue(self.commands('build'))
        self.assertFalse(self.commands('up'))
        self.assertNotIn(b'TEST:', self.terminal_output)
        self.assertNotIn('Usługi Ancore są gotowe.'.encode(), self.terminal_output)

    def test_terminal_interrupts_build_during_installation_and_local_update(self):
        # After the first interrupted build the saved configuration can be reused.
        for args, message in ((('install',), 'Przerwano instalację'),
                              (('control', 'update', '--local'), 'Przerwano aktualizację')):
            with self.subTest(args=args):
                self.calls.write_text('')
                process, master, slave = self.start_terminal(*args, INSTALLER_WAIT_FOR_INTERRUPT='build')
                original = termios.tcgetattr(slave)
                if args[0] == 'install':
                    self.terminal_review(master, slave)
                    os.write(master, b'\r')
                self.terminal_until(master, 'Budowanie obrazów')
                self.interrupt_compose(process, master, slave, original, 'build', message)
                self.assertIn(b'sh ancore-install.sh control', self.terminal_output)
                self.assertNotIn(self.password.encode(), self.terminal_output)
                self.assertFalse(self.commands('exec'))

    def test_terminal_hides_password_and_restores_echo_after_success(self):
        process, master, slave = self.start_terminal('install', TERM='dumb')
        original = termios.tcgetattr(slave)
        self.terminal_credentials(master, slave, wizard=False)
        self.terminal_until(master, 'Dostosować ustawienia usług?')
        os.write(master, b'\r')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assertEqual(termios.tcgetattr(slave), original)
        self.assertNotIn(b'\x1b', self.terminal_output)
        self.assertNotIn('Rozpocznij instalację'.encode(), self.terminal_output)
        self.assertNotIn(self.password.encode(), self.terminal_output)
        self.assertEqual(self.admin_input.read_text(), self.admin_fields + self.password + '\n')

    def test_terminal_restores_echo_after_interruption_during_password(self):
        process, master, slave = self.start_terminal('install', TERM='dumb')
        original = termios.tcgetattr(slave)
        self.terminal_profile(master)
        self.terminal_password_prompt(master, slave, 'Hasło administratora')
        process.send_signal(signal.SIGTERM)
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assertEqual(termios.tcgetattr(slave), original)
        self.assertFalse(self.commands('run'))
        self.assertFalse((self.root / 'deploy/.env').exists())

    def test_changed_address_preserves_existing_credentials_and_volume_project(self):
        self.prepare()
        before = self.config()
        changed = self.run_script('install', answers='192.0.2.11\n8090\n')
        self.assertEqual(changed.returncode, 0, changed.stdout + changed.stderr)
        after = self.config()
        self.assertEqual(after['ANCORE_PUBLIC_URL'], "'http://192.0.2.11:8090'")
        for key in ('SECRET_KEY', 'POSTGRES_PASSWORD', 'POSTGRES_ADMIN_PASSWORD',
                    'ONLYOFFICE_JWT_SECRET', 'ANCORE_PROJECT'):
            self.assertEqual(after[key], before[key])

    def test_invalid_address_and_port_reprompt_without_extra_configuration_questions(self):
        result = self.run_script('install', answers='http://192.0.2.10\nexample.test\n999.1.1.1\n192.0.2.10\nwrong\n0\n65536\n999999999999999999999\n8087\n' + self.admin_answers())
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.config()['ANCORE_HTTP_PORT'], "'8087'")
        self.assertEqual(self.config()['ANCORE_HOST'], "'192.0.2.10'")

    def test_eof_keeps_existing_configuration_and_never_builds(self):
        self.prepare()
        before = (self.root / 'deploy/.env').read_bytes()
        for answers in ('', '192.0.2.11\n'):
            with self.subTest(answers=answers):
                interrupted = self.run_script('install', answers=answers)
                self.assertNotEqual(interrupted.returncode, 0)
                self.assertEqual((self.root / 'deploy/.env').read_bytes(), before)
                self.assertFalse(self.commands('build'))
                self.assertFalse(self.commands('up'))

    def test_incomplete_existing_credentials_fail_without_replacement(self):
        self.prepare()
        path = self.root / 'deploy/.env'
        for key in ('SECRET_KEY', 'POSTGRES_PASSWORD', 'POSTGRES_ADMIN_PASSWORD', 'ONLYOFFICE_JWT_SECRET'):
            with self.subTest(key=key):
                original = path.read_text()
                broken = '\n'.join(line for line in original.splitlines() if not line.startswith(key + '=')) + '\n'
                path.write_text(broken)
                result = self.run_script('install', answers='\n\n')
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(path.read_text(), broken)
                self.assertFalse(self.commands('build'))
                path.write_text(original)

    def test_old_configuration_migrates_without_backup_tls_or_credential_changes(self):
        self.prepare()
        path = self.root / 'deploy/.env'
        original = self.config()
        path.write_text(path.read_text() + "ANCORE_TLS_MODE='direct'\nANCORE_BACKUP_DIR='/old/backups'\nBACKUP_KEEP='10'\n")
        path.rename(path.with_name('.env.production'))
        migrated = self.run_script('install', answers='\n\n')
        self.assertEqual(migrated.returncode, 0, migrated.stdout + migrated.stderr)
        self.assertEqual(self.config(), original)
        self.assertFalse((self.root / 'deploy/backups').exists())
        self.assertEqual(self.commands('exec')[0][-1], '--check-only')

    def test_occupied_host_port_aborts_before_build_or_start(self):
        result = self.run_script('install', answers='192.0.2.10\n\n' + self.admin_answers(),
                                 INSTALLER_LISTENERS='LISTEN 0 511 0.0.0.0:8080')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('8080', result.stderr)
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))
        self.assertNotIn('są gotowe', result.stdout)

    def test_other_container_port_is_rejected_but_own_web_is_allowed(self):
        self.prepare()
        rejected = self.run_script('control', 'start', INSTALLER_OTHER_PORTS='0.0.0.0:8080->80/tcp')
        self.assertNotEqual(rejected.returncode, 0)
        allowed = self.run_script('control', 'start', INSTALLER_WEB_ID='own-web',
                                  INSTALLER_LISTENERS='LISTEN 0 511 0.0.0.0:8080')
        self.assertEqual(allowed.returncode, 0, allowed.stdout + allowed.stderr)

    def test_docker_access_remote_endpoint_and_old_compose_fail_before_configuration(self):
        for environment in ({'INSTALLER_NO_ACCESS': '1'}, {'INSTALLER_ENDPOINT': 'ssh://remote'},
                            {'INSTALLER_OLD_COMPOSE': '1'}):
            with self.subTest(environment=environment):
                result = self.run_script('install', answers='192.0.2.10\n\n', **environment)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse((self.root / 'deploy/.env').exists())
                self.assertFalse(self.commands('build'))

    def test_failed_build_configuration_or_start_never_creates_admin_or_reports_ready(self):
        self.prepare()
        for arguments in (('install',), ('control', 'update', '--local')):
            for environment in ({'INSTALLER_BUILD_ERROR': '1'}, {'INSTALLER_START_ERROR': '1'},
                                {'INSTALLER_CONFIG_ERROR': '1'}):
                with self.subTest(arguments=arguments, environment=environment):
                    result = self.run_script(*arguments, answers='\n\n', **environment)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn('są gotowe', result.stdout)
        self.assertFalse([call for call in self.commands('exec') if '--check-only' not in call])

    def test_failed_admin_creation_never_reports_installation_ready(self):
        result = self.run_script('install', answers='192.0.2.10\n\n' + self.admin_answers(), INSTALLER_ADMIN_ERROR='1')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('sh ancore-install.sh control', result.stderr)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertEqual(len(self.commands('exec')), 1)
        self.assertEqual(self.commands('exec')[0][-1], '--from-stdin')
        self.assertNotIn('Usługi Ancore są gotowe.', result.stdout)
        self.assertNotIn('Adres Ancore:', result.stdout)
        self.assertFalse(self.commands('down'))
        self.assertFalse(self.commands('volume'))

    def test_plain_control_creates_an_account_only_when_selected(self):
        self.prepare()
        for args in ((), ('--plain',)):
            self.assertNotEqual(self.run_script('control', *args).returncode, 0)
            self.assertEqual(self.run_script('control', *args, answers='0\n').returncode, 0)
            result = self.run_script('control', *args, answers='9\n')
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual(self.commands('exec')[-1][-4:], ['backend', 'python', 'manage.py', 'createsuperuser'])
        for args in (('--from-ui info',), ('--plain', 'info'), ('--from-ui', 'invalid'), ('--from-ui', 'info', 'extra')):
            self.assertNotEqual(self.run_script('control', *args).returncode, 0)
        self.assertEqual(len(self.commands('exec')), 2)
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_plain_control_status_and_log_selection(self):
        self.prepare()
        result = self.run_script('control', answers='1\n')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('backend web storage postgres onlyoffice', result.stdout)
        self.assertEqual(self.commands('ps')[-1][-2:], ['ps', '-a'])
        for service in ('', 'storage'):
            result = self.run_script('control', '--plain', answers=f'2\n{service}\n')
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        for answers in ('2\n', '2\n--help\n', '2\nunknown\n'):
            self.assertNotEqual(self.run_script('control', answers=answers).returncode, 0)
        all_logs, storage_logs = self.commands('logs')
        self.assertEqual(all_logs[-3:], ['logs', '--tail=100', '--follow'])
        self.assertEqual(storage_logs[-4:], ['logs', '--tail=100', '--follow', 'storage'])
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))
        self.assertFalse(self.commands('exec'))

    def test_plain_control_requires_confirmation_before_service_changes_and_local_rebuild(self):
        self.prepare()
        before = (self.root / 'deploy/.env').read_bytes()
        for choice, expected in ((3, ['up']), (4, ['stop', 'up']), (5, ['stop']), (7, ['build', 'up'])):
            with self.subTest(choice=choice):
                self.calls.write_text('')
                cancel = self.run_script('control', '--plain', answers=f'{choice}\n\n')
                self.assertEqual(cancel.returncode, 0, cancel.stdout + cancel.stderr)
                self.assertFalse(self.recorded_calls())
                result = self.run_script('control', '--plain', answers=f'{choice}\nt\n')
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertNotIn('Podaj link do repozytorium GitHub', result.stdout)
                actions = [arg for call in self.recorded_calls() if '--help' not in call
                           for arg in call if arg in ('build', 'stop', 'up')]
                self.assertEqual(actions, expected)
                self.assertEqual((self.root / 'deploy/.env').read_bytes(), before)
                self.assertFalse(self.commands('exec'))

    def test_plain_control_opens_configuration_with_saved_defaults(self):
        self.prepare()
        before = self.config()
        result = self.run_script('control', '--plain', answers='8\n\n8090\n')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.config(), {**before, 'ANCORE_HTTP_PORT': "'8090'",
                                         'ANCORE_PUBLIC_URL': "'http://192.0.2.10:8090'"})
        self.assertEqual(len(self.commands('up')), 1)
        self.assertFalse(self.admin_input.exists())

    def test_terminal_control_offline_can_start_services_without_build(self):
        self.prepare()
        (self.root / 'offline').touch()
        process, master, slave = self.start_terminal('control')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Backend niedostępny')
        os.write(master, b'\t\t')
        self.terminal_until(master, 'Uruchom usługi')
        os.write(master, b'\x1b[B' * 5 + b'\r')
        self.terminal_until(master, 'Uruchomić usługi?')
        self.assertFalse(self.commands('up'))
        os.write(master, b'\x1b[B\r')
        self.terminal_until(master, 'Uruchomiono usługi')
        os.write(master, b'\x03')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertFalse(self.commands('build'))
        self.assertEqual(len(self.commands('exec')), 1)
        self.assertEqual(json.loads(self.admin_input.read_text()), {'action': 'status'})

    def test_control_can_stop_diagnostics_even_if_compose_config_is_broken(self):
        self.prepare()
        result = self.run_script('control', '--from-ui', 'debug-off', INSTALLER_CONFIG_ERROR='1')
        self.assertEqual(result.returncode, 0)
        self.assertEqual(result.stdout.strip(), '0')
        self.assertTrue(self.commands('ps'))
        self.assertFalse(self.commands('config'))
        self.assertFalse(self.commands('exec'))

    def test_control_info_returns_only_public_settings_and_service_state(self):
        self.prepare()
        result = self.run_script('control', '--from-ui', 'info')
        self.assertEqual(result.returncode, 0)
        lines = result.stdout.splitlines()
        self.assertEqual({line.partition('=')[0] for line in lines if '=' in line}, {
            'ANCORE_PUBLIC_URL', 'DJANGO_PORT', 'WEB_WORKERS', 'WEB_THREADS', 'POSTGRES_PORT',
            'ONLYOFFICE_CALLBACK_PORT', 'ONLYOFFICE_SHM_MB', 'DEBUG_PORT', 'ANCORE_DOMAINS',
        })
        self.assertIn('ANCORE_DOMAINS=', lines)
        self.assertIn('DEBUG_PORT=0', lines)
        self.assertEqual({line for line in lines if '=' not in line}, {'web', 'backend', 'postgres', 'storage', 'onlyoffice'})
        config = self.config()
        for key in self.service_secrets:
            self.assertNotIn(config[key].strip("'"), result.stdout + result.stderr)

    def test_control_domains_reconfigures_only_running_backend_and_keeps_settings(self):
        self.prepare()
        before = self.config()
        result = self.run_script('control', '--from-ui', 'domains', answers='app.example.org, https://TEAM.example.org/\n',
                                 ANCORE_DOMAINS='*', ANCORE_DOMAIN_ORIGINS='https://*.example.org',
                                 INSTALLER_EXPECT_UNSET='ANCORE_DOMAINS ANCORE_DOMAIN_ORIGINS')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.config(), {
            **before, 'ANCORE_DOMAINS': "'app.example.org,team.example.org'",
            'ANCORE_DOMAIN_ORIGINS': "'https://app.example.org,https://team.example.org'",
        })
        self.assertEqual(result.stdout.strip(), 'ANCORE_DOMAINS_SAVED=1')
        info = self.run_script('control', '--from-ui', 'info')
        self.assertIn('ANCORE_DOMAINS=app.example.org,team.example.org', info.stdout.splitlines())
        up, = self.commands('up')
        self.assertEqual(up[-1], 'backend')
        for flag in ('--no-deps', '--no-build', '--wait', 'never'):
            self.assertIn(flag, up)
        for action in ('build', 'stop', 'exec', 'volume', 'down'):
            self.assertFalse(self.commands(action))
        self.assertNotIn('app.example.org', self.calls.read_text())

    def test_control_domains_rejects_malformed_input_and_reports_partial_failure(self):
        self.prepare()
        original = self.config()
        for value in ('', '*.example.org\n', 'app.example.org\nextra\n'):
            result = self.run_script('control', '--from-ui', 'domains', answers=value)
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn('ANCORE_DOMAINS_SAVED', result.stdout)
            self.assertEqual(self.config(), original)
        self.assertFalse(self.commands('up'))
        result = self.run_script('control', '--from-ui', 'domains', answers='team.example.org\n',
                                 INSTALLER_START_ERROR='1')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('ANCORE_DOMAINS_SAVED=1', result.stdout)
        self.assertIn('Zapisano domeny', result.stderr)
        self.assertEqual(self.config()['ANCORE_DOMAINS'], "'team.example.org'")

    def test_plain_control_domains_does_not_start_stopped_services(self):
        self.prepare()
        (self.root / 'offline').touch()
        volume_mapping = '# ALLOWED_HOSTS stays in Compose\nvolumes:\n  postgres:\n    name: recovered-db\n'
        recovery = self.root / 'deploy/compose.recovery.yaml'
        recovery.write_text(volume_mapping)
        original = self.config()
        for answer in ('\n', 'team.example.org\nn\n'):
            result = self.run_script('control', '--plain', answers='10\n' + answer)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(self.config(), original)
        invalid = self.run_script('control', '--plain', answers='10\n*.example.org\nt\n')
        self.assertNotEqual(invalid.returncode, 0)
        self.assertEqual(self.config(), original)
        saved = self.run_script('control', '--plain', answers='10\nteam.example.org\nt\n')
        self.assertEqual(saved.returncode, 0, saved.stderr)
        self.assertIn('po uruchomieniu usług', saved.stdout)
        self.assertEqual(self.config()['ANCORE_DOMAINS'], "'team.example.org'")
        cleared = self.run_script('control', '--plain', answers='10\n-\nt\n')
        self.assertEqual(cleared.returncode, 0, cleared.stderr)
        self.assertIn('Obecne domeny: team.example.org', cleared.stdout)
        self.assertEqual(self.config(), original)
        self.assertEqual(recovery.read_text(), volume_mapping)
        self.assertFalse(self.commands('up'))
        self.assertFalse(self.commands('build'))

    def test_control_domains_imports_only_simple_domain_override(self):
        self.prepare()
        override = self.root / 'deploy/compose.recovery.yaml'
        content = ('# Własna domena\nservices:\n  backend:\n    environment:\n'
                   '      ALLOWED_HOSTS: "${ANCORE_HOST:?},localhost,old.example.org"\n'
                   '      CSRF_TRUSTED_ORIGINS: "${ANCORE_PUBLIC_URL:?},https://old.example.org"\n')
        override.write_text(content + 'volumes:\n  postgres:\n    name: recovered-db\n')
        info = self.run_script('control', '--from-ui', 'info')
        self.assertIn('ANCORE_DOMAIN_OVERRIDE=1', info.stdout.splitlines())
        blocked = self.run_script('control', '--from-ui', 'domains', answers='\n')
        self.assertNotEqual(blocked.returncode, 0)
        self.assertIn('recovered-db', override.read_text())
        self.assertFalse(self.commands('up'))
        override.write_text(content)
        info = self.run_script('control', '--from-ui', 'info')
        self.assertIn('ANCORE_DOMAINS=old.example.org', info.stdout.splitlines())
        saved = self.run_script('control', '--from-ui', 'domains', answers='old.example.org,new.example.org\n')
        self.assertEqual(saved.returncode, 0, saved.stderr)
        self.assertEqual(self.config()['ANCORE_DOMAINS'], "'old.example.org,new.example.org'")
        self.assertFalse(override.exists())
        self.assertNotIn(str(override.resolve()), self.commands('up')[0])

    def test_terminal_control_edits_domains_and_reads_them_back(self):
        process, master, slave, original = self.open_admin_panel()
        os.write(master, b'\x1b[A\x1b[A\r')
        self.terminal_until(master, 'Własne domeny')
        os.write(master, b'app.example.org,https://team.example.org/\r')
        self.terminal_until(master, 'Potwierdź')
        self.assertFalse(self.commands('up'))
        os.write(master, b'\x1b[B\r')
        self.terminal_until(master, 'Zapisano domeny')
        os.write(master, b'\r')
        self.terminal_until(master, 'app.example.org,team.example.org')
        os.write(master, b'\x03')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertFalse(self.commands('build'))
        self.assertEqual(self.config()['ANCORE_DOMAINS'], "'app.example.org,team.example.org'")

    def test_terminal_control_hands_off_to_configuration_and_update_without_applying(self):
        self.prepare()
        for keys, label in ((b'\x1b[A\r', 'Adres IP serwera'), (b'\t\t\x1b[A\r', 'Repozytorium GitHub')):
            with self.subTest(label=label):
                process, master, slave = self.start_terminal('control')
                original = termios.tcgetattr(slave)
                self.terminal_until(master, 'Rejestracja kont')
                os.write(master, keys)
                self.terminal_until(master, label)
                os.write(master, b'\x1b')
                self.assertEqual(self.terminal_exit(process), 130)
                self.assert_terminal_restored(slave, original)
                self.assertFalse(self.commands('build'))
                self.assertFalse(self.commands('up'))

    def test_terminal_control_shows_all_containers(self):
        process, master, slave, original = self.open_admin_panel()
        os.write(master, b'\t\t' + b'\x1b[A' * 4 + b'\r')
        self.terminal_until(master, 'backend web storage postgres onlyoffice')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertEqual(self.commands('ps')[-1][-2:], ['ps', '-a'])
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_terminal_control_follows_logs_for_the_selected_service(self):
        process, master, slave, original = self.open_admin_panel()
        os.write(master, b'\t\t' + b'\x1b[A' * 3 + b'\r')
        self.terminal_until(master, 'Wszystkie usługi')
        self.assertFalse(self.commands('logs'))
        os.write(master, b'\x1b[B' * 3 + b'\r')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        logs, = self.commands('logs')
        self.assertEqual(logs[-3:], ['--tail=100', '--follow', 'storage'])
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_terminal_control_rebuilds_local_sources_only_after_confirmation(self):
        process, master, slave, original = self.open_admin_panel()
        os.write(master, b'\t\t\x1b[A\x1b[A\r')
        self.terminal_until(master, 'Przebudować lokalnie?')
        os.write(master, b'\r')  # The first choice cancels.
        self.terminal_until(master, 'Przebuduj lokalnie')
        self.assertFalse(self.commands('build'))
        os.write(master, b'\r\x1b[B\r')
        self.terminal_until(master, 'Aktualizacja zakończona')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertNotIn(b'Repozytorium GitHub', self.terminal_output)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)

    def open_admin_panel(self, **size):
        self.prepare()
        process, master, slave = self.start_terminal('control', INSTALLER_SECRET_DIGESTS=secret_digests(self.password), **size)
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Rejestracja kont')
        self.assertIn(b'PANEL ADMINISTRACYJNY', self.terminal_output)
        return process, master, slave, original

    def close_admin_panel(self, process, master, slave, original):
        os.write(master, b'\x03')
        self.assertIn(self.terminal_exit(process), (0, 130))
        self.assert_terminal_restored(slave, original)
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))
        self.assertNotIn(self.password.encode(), self.terminal_output)
        for path in (self.calls, self.admin_input, self.root / 'deploy/.env'):
            self.assertNotIn(self.password.encode(), path.read_bytes())
        events = [json.loads(line) for line in self.admin_input.read_text().splitlines()]
        self.assertEqual(events[0], {'action': 'status'})
        return [event for event in events if event['action'] != 'status']

    def test_terminal_control_disables_registration_after_confirmation(self):
        process, master, slave, original = self.open_admin_panel(columns=197, rows=55)
        start = self.terminal_offset
        os.write(master, b'\r')
        self.terminal_until(master, 'Potwierdź')
        os.write(master, b'\x1b[B\r')
        self.terminal_until(master, 'Zapisano')
        # With automatic CR on LF, a bare LF moves the confirmation and
        # shortcut bar to column zero, outside subsequent panel repaints.
        self.assertNotRegex(self.terminal_output[start:], rb'(?<!\r)\n')
        changes = self.close_admin_panel(process, master, slave, original)
        self.assertEqual(changes, [{'action': 'registration', 'enabled': False}])

    def test_terminal_control_confirmation_defaults_to_cancel(self):
        process, master, slave, original = self.open_admin_panel()
        os.write(master, b'\r')
        self.terminal_until(master, 'Potwierdź')
        os.write(master, b'\r\t')
        self.terminal_until(master, 'Dodaj administratora')
        self.assertEqual(self.close_admin_panel(process, master, slave, original), [])

    def test_terminal_control_interrupts_service_operation_in_short_window(self):
        self.prepare()
        process, master, slave = self.start_terminal(
            'control', columns=32, rows=14, NO_COLOR='1', INSTALLER_WAIT_FOR_INTERRUPT='stop',
        )
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Rejestracja kont')
        os.write(master, b'\t\t')
        self.terminal_until(master, 'Nginx')
        # Scroll from Nginx to Stop in a list showing only four rows at a time.
        os.write(master, b'\x1b[<65;14;7M' * 7)
        self.terminal_until(master, 'Zatrzymaj usługi')
        os.write(master, b'\r')
        self.terminal_until(master, 'Potwierdź')
        self.assertFalse(self.commands('stop'))
        os.write(master, b'\x1b[B\r')
        self.terminal_until(master, 'Zmiana stanu usług')
        self.interrupt_compose(process, master, slave, original, 'stop', 'Przerwano operację')
        self.assertNotIn('Zatrzymano usługi'.encode(), self.terminal_output)

    def test_terminal_control_changes_password_only_over_stdin(self):
        process, master, slave, original = self.open_admin_panel()
        os.write(master, b'\t')
        self.terminal_until(master, 'Dodaj administratora')
        self.terminal_until(master, 'admin@example.test')
        os.write(master, b'\x1b[B\r')
        self.terminal_until(master, 'Zmień hasło')
        os.write(master, b'\r')
        self.terminal_password_prompt(master, slave, 'Hasło administratora')
        self.terminal_password_prompt(master, slave, 'Powtórz hasło')
        os.write(master, self.password.encode())
        self.terminal_until(master, '••••')
        os.write(master, b'\t' + self.password.encode() + b'\x1bOQ')  # F2
        self.terminal_until(master, 'Zapisano')
        changes = self.close_admin_panel(process, master, slave, original)
        self.assertEqual(changes, [{'action': 'password', 'id': 1}])

    def test_standalone_compose_status_does_not_build_or_start(self):
        self.prepare()
        result = self.run_script('control', 'status', INSTALLER_STANDALONE='1')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue(any(call[0] == 'docker-compose' for call in self.commands('ps')))
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_storage_logs_can_be_selected(self):
        self.prepare()
        result = self.run_script('control', 'logs', 'storage')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        logs, = self.commands('logs')
        self.assertEqual(logs[-3:], ['--tail=100', '--follow', 'storage'])

    def test_help_lists_only_install_and_control_without_docker(self):
        for arguments in ((), ('--help',), ('-h',), ('control', '--help'), ('control', '-h')):
            with self.subTest(arguments=arguments):
                result = self.run_script(*arguments, INSTALLER_NO_ACCESS='1')
                self.assertEqual(result.returncode, 0)
                commands = [line.split()[2] for line in result.stdout.splitlines()
                            if line.lstrip().startswith('sh ancore-install.sh ')]
                self.assertEqual(commands, ['install', 'control'])
        self.assertFalse(self.calls.exists())

    def test_unknown_and_retired_commands_fail_before_docker(self):
        for arguments in (('not-a-command',), ('backup',), ('restore',), ('configure',), ('setup',), ('--plain',),
                          ('start',), ('stop',), ('restart',), ('status',), ('logs',),
                          ('update',), ('update', '--local'),
                          ('admin',), ('admin', '--help'), ('admin', 'status'), ('admin', 'update', '--local'),
                          ('control', 'unknown'), ('control', 'logs', 'unknown'), ('control', 'logs', 'storage', 'web'),
                          ('control', 'start', '--configure-only'), ('install', '--url', 'https://example.test')):
            with self.subTest(arguments=arguments):
                result = self.run_script(*arguments, answers='0\n')
                self.assertNotEqual(result.returncode, 0)
                if arguments[0] == 'admin':
                    self.assertIn('sh ancore-install.sh control', result.stderr)
                if arguments[-1] == '--local':
                    self.assertIn('sh ancore-install.sh control update --local', result.stderr)
        self.assertFalse(self.calls.exists())

    def test_terminal_update_linux_compiler_skips_admin_check_and_forwards_local_mode(self):
        self.prepare()
        process, master, _ = self.start_linux_compiler('control', 'update', '--local')
        self.terminal_until(master, 'AKTUALIZACJA SERWERA')
        self.terminal_until(master, 'Pobieranie Go')
        self.terminal_until(master, 'TEST: kreator https://github.com/KreanOff/ancore.git --local')
        self.assertEqual(self.terminal_exit(process), 130)
        self.assertFalse(self.commands('exec'))
        compiler, = self.commands('run')
        self.assertEqual(self.commands('build'), [compiler])  # Only go build.

    def test_terminal_update_accepts_official_repository_on_enter(self):
        self.prepare_git_update()
        self.git('config', '--global', '--add', f'url.{self.source}.insteadOf', 'https://github.com/KreanOff/ancore.git')
        (self.source / 'version.txt').write_text('Official release.\n')
        revision = self.commit_source()
        before = (self.root / 'deploy/.env').read_bytes()

        process, master, slave = self.start_terminal('control', 'update')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Repozytorium GitHub')
        self.assertIn(b'AKTUALIZACJA SERWERA', self.terminal_output)
        self.assertFalse((self.root / '.git/FETCH_HEAD').exists())
        os.write(master, b'\r')
        self.terminal_until(master, 'Aktualizacja zakończona')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
        self.assertIn(revision[:8].encode(), self.terminal_output)
        self.assertIn(b'http://192.0.2.10:8080', self.terminal_output)
        self.assertEqual((self.root / 'deploy/.env').read_bytes(), before)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertNotIn(b'version.txt', self.terminal_output)  # Git merge diffstat.
        self.assertNotIn(b'TEST:', self.terminal_output)

    def test_terminal_update_retries_invalid_link_before_fetch(self):
        self.prepare_git_update()
        process, master, slave = self.start_terminal('control', 'update', columns=80, NO_COLOR='1')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Repozytorium GitHub')
        os.write(master, b'not-a-link\r')
        self.terminal_until(master, 'Podaj adres repozytorium')
        self.assertFalse((self.root / '.git/FETCH_HEAD').exists())
        self.assertFalse(self.commands('build'))
        os.write(master, b'\x15git@github.com:installer-test/ancore.git\r')
        self.terminal_until(master, 'Aktualizacja zakończona')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertNotIn(b'TEST:', self.terminal_output)

    def test_terminal_update_plain_keeps_logs_after_git_exec(self):
        self.prepare_git_update()
        process, master, _ = self.start_terminal('control', 'update', '--plain')
        self.terminal_until(master, 'Podaj link do repozytorium GitHub:')
        os.write(master, (self.github_url + '\r').encode())
        self.terminal_until(master, 'TEST: Docker build')
        self.terminal_until(master, 'Usługi Ancore są gotowe.')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assertNotIn(b'\x1b[?1049h', self.terminal_output)
        self.assertEqual(len(self.commands('build')), 1)

    def test_terminal_update_cancels_before_fetch(self):
        self.prepare_git_update()
        process, master, slave = self.start_terminal('control', 'update')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Repozytorium GitHub')
        os.write(master, b'\x1b')
        self.terminal_until(master, 'Anulowano aktualizację')
        self.assertEqual(self.terminal_exit(process), 130)
        self.assert_terminal_restored(slave, original)
        self.assertFalse((self.root / '.git/FETCH_HEAD').exists())
        self.assertEqual(self.git('rev-parse', 'HEAD'), self.initial_revision)
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_terminal_update_local_runs_without_prompting(self):
        self.prepare()
        process, master, slave = self.start_terminal('control', 'update', '--local')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Aktualizacja zakończona')
        self.assertEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertIn(b'AKTUALIZACJA SERWERA', self.terminal_output)
        self.assertNotIn(b'Repozytorium GitHub', self.terminal_output)
        self.assertNotIn(b'Adres IP serwera', self.terminal_output)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertFalse(self.commands('exec'))

    def test_terminal_update_reports_build_error_without_raw_logs(self):
        self.prepare_git_update()
        process, master, slave = self.start_terminal(
            'control', 'update', self.github_url, 'main', INSTALLER_BUILD_ERROR='1')
        original = termios.tcgetattr(slave)
        self.terminal_until(master, 'Błąd aktualizacji')
        self.assertNotEqual(self.terminal_exit(process), 0)
        self.assert_terminal_restored(slave, original)
        self.assertNotIn(b'Repozytorium GitHub', self.terminal_output)
        self.assertNotIn(b'TEST:', self.terminal_output)
        self.assertIn(b'sh ancore-install.sh control update --local', self.terminal_output)
        self.assertNotIn('Aktualizacja zakończona'.encode(), self.terminal_output)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertFalse(self.commands('up'))
        self.assertFalse(self.commands('stop'))

    def test_previous_installer_can_complete_its_in_progress_plain_update(self):
        self.prepare()
        for arguments in (('update', '--local'), ('admin', 'update', '--local')):
            with self.subTest(arguments=arguments):
                self.calls.write_text('')
                result = self.run_script(*arguments, ANCORE_UPDATE_MODE='plain')
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertNotIn('Podaj link do repozytorium GitHub', result.stdout)
                self.assertEqual(len(self.commands('build')), 1)
                self.assertEqual(len(self.commands('up')), 1)
                self.assertFalse(self.commands('exec'))

    def test_local_update_requires_configuration_then_builds_without_prompting(self):
        missing = self.run_script('control', 'update', '--local')
        self.assertNotEqual(missing.returncode, 0)
        self.assertFalse((self.root / 'deploy/.env').exists())
        self.prepare()
        before = (self.root / 'deploy/.env').read_bytes()
        update = self.run_script('control', 'update', '--local')
        self.assertEqual(update.returncode, 0, update.stdout + update.stderr)
        self.assertNotIn('Podaj link do repozytorium GitHub:', update.stdout)
        self.assertEqual((self.root / 'deploy/.env').read_bytes(), before)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertFalse(self.commands('run'))
        self.assertFalse(self.commands('exec'))

        no_git = self.root.parent / 'path without git'
        no_git.mkdir()
        for command in ('docker', 'ss', 'sh', 'dirname', 'sed', 'grep', 'cat'):
            executable = shutil.which(command, path=self.environment['PATH'])
            self.assertIsNotNone(executable, command)
            (no_git / command).symlink_to(executable)
        self.calls.write_text('')
        local = self.run_script('control', 'update', '--local', PATH=str(no_git))
        self.assertEqual(local.returncode, 0, local.stdout + local.stderr)
        self.assertEqual(len(self.commands('build')), 1)
        help_result = self.run_script('control', 'update', '--help', PATH=str(no_git), INSTALLER_NO_ACCESS='1')
        self.assertEqual(help_result.returncode, 0, help_result.stdout + help_result.stderr)
        self.assertNotIn('Podaj link do repozytorium GitHub:', help_result.stdout)
        self.calls.write_text('')
        remote = self.run_script('control', 'update', 'https://github.com/installer-test/ancore', PATH=str(no_git))
        self.assertNotEqual(remote.returncode, 0)
        self.assertIn('git', remote.stderr)
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))

    def test_git_update_prompt_downloads_sources_and_reexecutes_new_installer_before_building(self):
        self.prepare_git_update()
        preserved = {}
        for name in ('deploy/.env', 'deploy/compose.recovery.yaml', 'media/private-upload.txt'):
            path = self.root / name
            if name != 'deploy/.env':
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('Local installation data.\n')
            preserved[name] = path.read_bytes()
        (self.source / 'version.txt').write_text('updated\n')
        (self.source / 'new-source.txt').write_text('New application source.\n')
        (self.source / 'obsolete.txt').unlink()
        installer = self.source / 'ancore-install.sh'
        installer.write_text(installer.read_text().replace(
            'set -eu\n', "set -eu\necho 'TEST: nowy instalator.'\n", 1))
        runtime = self.source / 'deploy/cli/runtime.sh'
        runtime.write_text(runtime.read_text().replace(
            'ancore_build() {\n',
            'ancore_build() {\n'
            '    [ "$(cat version.txt)" = updated ] || exit 23\n'
            '    [ -f new-source.txt ] && [ ! -e obsolete.txt ] || exit 24\n'
            "    echo 'TEST: nowy runtime przed budowaniem.'\n", 1))
        revision = self.commit_source()

        result = self.run_script('control', 'update', answers=f' \t{self.github_url}/\t  \n')

        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.count('Podaj link do repozytorium GitHub:'), 1)
        self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
        self.assertEqual(self.git('config', '--get', 'remote.origin.url'), self.original_origin)
        self.assertEqual(self.git('symbolic-ref', '--short', 'HEAD'), 'main')
        self.assertEqual(result.stdout.count('TEST: nowy instalator.'), 1)
        self.assertEqual(result.stdout.count('TEST: nowy runtime przed budowaniem.'), 1)
        self.assertLess(result.stdout.index('TEST: nowy runtime przed budowaniem.'),
                        result.stdout.index('Usługi Ancore są gotowe.'))
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertIn(str((self.root / 'deploy/compose.recovery.yaml').resolve()), self.commands('up')[0])
        self.assertFalse(self.commands('exec'))
        self.assertFalse(self.commands('stop'))
        self.assertFalse(self.commands('volume'))
        for name, content in preserved.items():
            self.assertEqual((self.root / name).read_bytes(), content)

    def test_git_update_keeps_sources_readable_and_local_data_private(self):
        self.prepare_git_update()
        private_upload = self.root / 'media/private-upload.txt'
        private_upload.parent.mkdir()
        private_upload.write_text('Private installation data.\n')
        private_upload.chmod(0o600)
        preserved = {path: path.read_bytes() for path in
                     (self.root / 'deploy/.env', private_upload)}
        (self.root / 'backend/ancore/settings.py').chmod(0o600)
        (self.source / 'backend/ancore/settings.py').write_text('# Updated settings.\n')
        template = self.source / 'backend/new_component/templates/view.html'
        template.parent.mkdir(parents=True)
        template.write_text('New application template.\n')
        executable = self.source / 'scripts/new-command.sh'
        executable.write_text('#!/bin/sh\nexit 0\n')
        executable.chmod(0o755)
        runtime = self.source / 'deploy/cli/runtime.sh'
        runtime.write_text(runtime.read_text().replace(
            'ancore_build() {\n',
            'ancore_build() {\n    : > media/update-private.txt\n', 1))
        revision = self.commit_source()

        result = self.run_script('control', 'update', self.github_url)

        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
        for name, mode in (
            ('backend/ancore/settings.py', 0o644),
            ('backend/new_component/templates/view.html', 0o644),
            ('backend/new_component', 0o755),
            ('backend/new_component/templates', 0o755),
            ('scripts/new-command.sh', 0o755),
            ('media/update-private.txt', 0o600),
        ):
            with self.subTest(path=name):
                self.assertEqual((self.root / name).stat().st_mode & 0o777, mode)
        for path, content in preserved.items():
            with self.subTest(path=path.relative_to(self.root)):
                self.assertEqual(path.read_bytes(), content)
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.git('status', '--porcelain'), '')

    def test_plain_control_git_update_uses_official_repository_on_enter(self):
        self.prepare_git_update()
        official_url = 'https://github.com/KreanOff/ancore.git'
        self.git('config', '--global', '--add', f'url.{self.source}.insteadOf', official_url)
        (self.source / 'version.txt').write_text('Official release.\n')
        revision = self.commit_source()

        result = self.run_script('control', '--plain', answers='6\n\n')

        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('oficjalnego repozytorium Ancore', result.stdout)
        self.assertEqual(result.stdout.count('Podaj link do repozytorium GitHub:'), 1)
        self.assertIn(f'Pobieranie kodu z {official_url} (gałąź: main)', result.stdout)
        self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)

    def test_git_update_prompt_retries_invalid_links_until_valid_input(self):
        self.prepare_git_update()
        (self.source / 'version.txt').write_text('Corrected link release.\n')
        revision = self.commit_source()
        answers = 'not a GitHub link\nhttps://github.com/installer-test/ancore\\repo\n'

        result = self.run_script('control', 'update', answers=answers + self.github_url + '\n')

        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.count('Podaj link do repozytorium GitHub:'), 3)
        self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertEqual(len(self.commands('up')), 1)
        self.assertFalse(self.commands('exec'))

    def test_git_update_prompt_eof_without_valid_input_never_calls_git_or_docker(self):
        self.prepare_git_update()
        configuration = (self.root / 'deploy/.env').read_bytes()
        git_calls = self.root.parent / 'unexpected-git-call.txt'
        git_stub = self.bin / 'git'
        git_stub.write_text(
            f'#!{sys.executable}\nfrom pathlib import Path\n'
            f'Path({str(git_calls)!r}).write_text("Git must wait for a valid link.")\n'
            'raise SystemExit(1)\n'
        )
        git_stub.chmod(0o700)
        for answers in ('', 'not a GitHub link\n',
                        'https://github.com/installer-test/$(touch should-not-exist)\n'):
            with self.subTest(answers=answers):
                self.calls.write_text('')
                result = self.run_script('control', 'update', answers=answers)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(result.stdout.count('Podaj link do repozytorium GitHub:'),
                                 len(answers.splitlines()) + 1)
                self.assertFalse(self.recorded_calls())
                self.assertFalse(git_calls.exists())
                self.assertFalse((self.root / '.git/FETCH_HEAD').exists())
                self.assertFalse((self.root / 'should-not-exist').exists())
                self.assertEqual((self.root / 'deploy/.env').read_bytes(), configuration)
                self.assertNotIn('Usługi Ancore są gotowe.', result.stdout)
        git_stub.unlink()
        self.assertEqual(self.git('rev-parse', 'HEAD'), self.initial_revision)

    def test_git_update_accepts_repository_links_and_uses_current_branch(self):
        self.prepare_git_update()
        self.git('branch', '-m', 'production')
        self.git('tag', 'production')
        self.git('checkout', '-b', 'production', cwd=self.source)
        (self.source / 'version.txt').write_text('production release\n')
        revision = self.commit_source()
        for url in ('https://github.com/installer-test/ancore',
                    'https://github.com/installer-test/ancore/',
                    'https://github.com/installer-test/ancore.git/',
                    'git@github.com:installer-test/ancore',
                    'git@github.com:installer-test/ancore.git'):
            with self.subTest(url=url):
                self.calls.write_text('')
                result = self.run_script('control', 'update', url)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertNotIn('Podaj link do repozytorium GitHub:', result.stdout)
                self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
                self.assertEqual(self.git('symbolic-ref', 'HEAD'), 'refs/heads/production')
                self.assertEqual(len(self.commands('build')), 1)
                self.assertEqual(len(self.commands('up')), 1)

    def test_git_update_accepts_an_explicit_branch_without_changing_origin(self):
        self.prepare_git_update()
        self.git('checkout', '-b', 'release/next', cwd=self.source)
        (self.source / 'version.txt').write_text('selected release\n')
        revision = self.commit_source()

        result = self.run_script('control', 'update', self.github_url, 'release/next')

        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertNotIn('Podaj link do repozytorium GitHub:', result.stdout)
        self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
        self.assertEqual(self.git('config', '--get', 'remote.origin.url'), self.original_origin)
        self.assertEqual(self.git('symbolic-ref', '--short', 'HEAD'), 'main')

    def test_git_update_rejects_local_changes_including_staged_and_untracked_files(self):
        self.prepare_git_update()
        (self.source / 'version.txt').write_text('remote release\n')
        self.commit_source()
        for kind in ('modified', 'staged', 'untracked'):
            with self.subTest(kind=kind):
                path = self.root / ('local-notes.txt' if kind == 'untracked' else 'version.txt')
                path.write_text('Do not overwrite this local change.\n')
                if kind == 'staged':
                    self.git('add', 'version.txt')
                status = self.git('status', '--porcelain')
                self.assert_update_rejected(self.github_url)
                self.assertEqual(self.git('status', '--porcelain'), status)
                self.assertEqual(path.read_text(), 'Do not overwrite this local change.\n')
                if kind == 'untracked':
                    path.unlink()
                else:
                    self.git('restore', '--staged', '--worktree', 'version.txt')

    def test_git_update_rejects_divergent_history_and_detached_head(self):
        self.prepare_git_update()
        (self.root / 'local-source.txt').write_text('Local commit.\n')
        self.git('add', 'local-source.txt')
        self.git('commit', '-m', 'Local source change')
        self.assert_update_rejected(self.github_url)
        (self.source / 'version.txt').write_text('Remote commit.\n')
        self.commit_source()
        self.assert_update_rejected(self.github_url)
        self.git('checkout', '--detach', self.initial_revision)
        self.assert_update_rejected(self.github_url)

    def test_git_update_rejects_missing_branch_and_fetch_failure_before_building(self):
        self.prepare_git_update()
        self.assert_update_rejected(self.github_url, 'missing-branch')
        self.source.rename(self.source.with_name('temporarily unavailable source'))
        self.assert_update_rejected(self.github_url)

    def test_git_update_rejects_incomplete_or_symlinked_application_sources(self):
        self.prepare_git_update()
        for index, (name, symlink) in enumerate((('manage.py', False), ('deploy/compose.yaml', True))):
            with self.subTest(name=name, symlink=symlink):
                branch = f'invalid-layout-{index}'
                self.git('checkout', '-b', branch, self.initial_revision, cwd=self.source)
                path = self.source / name
                path.unlink()
                if symlink:
                    path.symlink_to('Dockerfile')
                self.commit_source()
                self.assert_update_rejected(self.github_url, branch)

    def test_git_update_rejects_sources_that_track_configuration_or_local_data(self):
        self.prepare_git_update()
        for index, name in enumerate(('deploy/.env', 'deploy/compose.recovery.yaml', '.env',
                                      'media/upload.txt', 'private_documents/file.txt',
                                      'deploy/backups/archive.txt')):
            with self.subTest(name=name):
                local = self.root / name
                if name != 'deploy/.env':
                    local.parent.mkdir(parents=True, exist_ok=True)
                    local.write_text('Private local data.\n')
                original = local.read_bytes()
                branch = f'protected-path-{index}'
                self.git('checkout', '-b', branch, self.initial_revision, cwd=self.source)
                remote = self.source / name
                remote.parent.mkdir(parents=True, exist_ok=True)
                remote.write_text('Must never replace local data.\n')
                self.git('add', '--force', name, cwd=self.source)
                self.commit_source()
                self.assert_update_rejected(self.github_url, branch)
                self.assertEqual(local.read_bytes(), original)

    def test_git_update_does_not_overwrite_other_ignored_files(self):
        self.prepare_git_update()
        (self.root / '.git/info/exclude').write_text('local-cache.txt\n')
        (self.root / 'local-cache.txt').write_text('Keep local content.\n')
        (self.source / 'local-cache.txt').write_text('Incoming tracked content.\n')
        self.commit_source()
        self.assertEqual(self.git('status', '--porcelain'), '')

        self.assert_update_rejected(self.github_url)

        self.assertEqual((self.root / 'local-cache.txt').read_text(), 'Keep local content.\n')

    def test_git_update_rejects_invalid_urls_branches_and_extra_arguments(self):
        self.prepare_git_update()
        for arguments in (('http://github.com/installer-test/ancore',),
                          ('https://github.com.example.test/installer-test/ancore',),
                          ('https://token@github.com/installer-test/ancore',),
                          ('https://github.com/installer-test/ancore/tree/main',),
                          ('https://github.com/installer-test/ancore?token=private',),
                          ('https://github.com/installer-test/ancore#main',),
                          ('https://github.com/installer-test/$(touch should-not-exist)',),
                          ('--upload-pack=touch should-not-exist',),
                          ('--local', 'main'),
                          (self.github_url, '--upload-pack=false'),
                          (self.github_url, 'main', 'extra')):
            with self.subTest(arguments=arguments):
                self.assert_update_rejected(*arguments)
        self.assertFalse((self.root / 'should-not-exist').exists())
        self.assertFalse((self.root / '.git/FETCH_HEAD').exists())

    def test_git_update_requires_checkout_at_the_installer_root(self):
        self.prepare()
        result = self.run_script('control', 'update', 'https://github.com/installer-test/ancore')
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.root / '.git').exists())
        self.assertFalse(self.commands('build'))
        # A parent repository must not accidentally become the deployment target.
        self.git('init', '--initial-branch=main', cwd=self.root.parent)
        result = self.run_script('control', 'update', 'https://github.com/installer-test/ancore')
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('up'))
        self.assertFalse((self.root.parent / '.git/FETCH_HEAD').exists())

    def test_git_update_build_failure_keeps_services_running_without_success_message(self):
        self.prepare_git_update()
        (self.source / 'version.txt').write_text('Next release.\n')
        revision = self.commit_source()

        result = self.run_script('control', 'update', self.github_url, INSTALLER_BUILD_ERROR='1')

        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.git('rev-parse', 'HEAD'), revision)
        self.assertEqual(len(self.commands('build')), 1)
        self.assertFalse(self.commands('up'))
        self.assertFalse(self.commands('stop'))
        self.assertFalse(self.commands('down'))
        self.assertNotIn('Usługi Ancore są gotowe.', result.stdout)

    def test_start_restart_and_stop_preserve_data_without_rebuilding_or_admin_prompts(self):
        self.prepare()
        started = self.run_script('control', 'start')
        self.assertEqual(started.returncode, 0, started.stdout + started.stderr)
        self.assertIn('--pull', self.commands('up')[0])
        self.assertIn('never', self.commands('up')[0])
        restarted = self.run_script('control', 'restart')
        self.assertEqual(restarted.returncode, 0, restarted.stdout + restarted.stderr)
        stopped = self.run_script('control', 'stop')
        self.assertEqual(stopped.returncode, 0, stopped.stdout + stopped.stderr)
        self.assertFalse(self.commands('build'))
        self.assertFalse(self.commands('pull'))
        self.assertFalse(self.commands('down'))
        self.assertFalse(self.commands('volume'))
        self.assertFalse(self.commands('exec'))

    def test_recovered_installation_keeps_its_existing_volume_mapping(self):
        self.prepare()
        override = self.root / 'deploy/compose.recovery.yaml'
        content = ('volumes:\n  postgres:\n    name: previous-recovery-postgres\n'
                   '  private:\n    name: previous-recovery-private\n'
                   '  media:\n    name: previous-recovery-media\n')
        override.write_text(content)
        for arguments, answers in ((('control', 'start'), ''), (('control', 'update', '--local'), ''),
                                   (('install',), '\n\n')):
            with self.subTest(arguments=arguments):
                self.calls.write_text('')
                result = self.run_script(*arguments, answers=answers)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertIn(str(override.resolve()), self.commands('up')[0])
                self.assertEqual(override.read_text(), content)
                self.assertFalse(self.commands('volume'))

    def test_retired_office_launcher_fails_before_creating_configuration(self):
        result = subprocess.run(['sh', str(self.root / 'scripts/start_office.sh')], cwd=self.bin,
                                capture_output=True, text=True, env=self.environment, timeout=30)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Brak lokalnej konfiguracji deploy/office.compose.yml', result.stderr)
        self.assertFalse((self.root / '.env.office').exists())
        self.assertFalse(self.calls.exists())
