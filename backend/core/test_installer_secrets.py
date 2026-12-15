"""Exercise the private stdin protocol of the production configurator."""
from pathlib import Path
import os
import shutil
import subprocess
import sys
import tempfile

from django.conf import settings
from django.test import SimpleTestCase


KEYS = ('SECRET_KEY', 'POSTGRES_PASSWORD', 'POSTGRES_ADMIN_PASSWORD', 'ONLYOFFICE_JWT_SECRET')
VALUES = (b'D' * 50, b'P' * 16, b'A' * 16, b'J' * 32)
SERVICES = (
    VALUES[0], b'1024', b'32', b'64',
    b'test_db', b'65535', b'app_1', VALUES[1], b'_admin', VALUES[2],
    VALUES[3], b'9081', b'4096', b'10.1-RC_2',
)
DEFAULTS = {
    'DJANGO_PORT': '8000', 'WEB_WORKERS': '2', 'WEB_THREADS': '4',
    'POSTGRES_DB': 'ancore', 'POSTGRES_PORT': '5432', 'POSTGRES_USER': 'ancore', 'POSTGRES_ADMIN_USER': 'postgres',
    'ONLYOFFICE_CALLBACK_PORT': '8081', 'ONLYOFFICE_SHM_MB': '256', 'ONLYOFFICE_IMAGE': 'onlyoffice/documentserver:10.0',
}


def lines(values):
    return b'\n'.join(values) + b'\n'


class InstallerSecretsTests(SimpleTestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.deploy = Path(directory.name) / 'deploy'
        script = self.deploy / 'cli/configure.py'
        script.parent.mkdir(parents=True)
        shutil.copyfile(settings.BASE_DIR / 'deploy/cli/configure.py', script)
        self.command = [sys.executable, str(script), '192.0.2.10', '8080']
        self.env = self.deploy / '.env'

    def configure(self, data=None, flag='--secrets-stdin'):
        command = self.command if data is None else [*self.command, flag]
        result = subprocess.run(command, input=data, capture_output=True, timeout=10)
        private_fields = {'--secrets-stdin': range(4), '--services-stdin': (0, 7, 9, 10)}
        for index, value in enumerate((data or b'').split(b'\n')):
            if value and index in private_fields.get(flag, ()):
                self.assertNotIn(value, result.stdout + result.stderr)
        return result

    def read_config(self):
        pairs = (line.split('=', 1) for line in self.env.read_text().splitlines() if '=' in line)
        return {key: value[1:-1] for key, value in pairs}

    def read_secrets(self):
        self.assertEqual(self.env.stat().st_mode & 0o777, 0o600)
        entries = self.read_config()
        return tuple(entries[key].encode() for key in KEYS)

    def test_manual_values_are_private_and_preserved_on_reconfiguration(self):
        result = self.configure(lines(VALUES))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.read_secrets(), VALUES)
        self.assertEqual(self.configure().returncode, 0)
        self.assertEqual(self.read_secrets(), VALUES)

    def test_postgres_init_keeps_the_app_password_out_of_psql_arguments(self):
        stub = self.deploy / 'psql'
        stub.write_text('#!/bin/sh\nprintf "%s\\n" "$@"\ncat\n')
        stub.chmod(0o700)
        password = 'Test-only$Postgres!42'
        env = dict(os.environ, PATH=str(self.deploy) + os.pathsep + os.environ['PATH'],
                   ANCORE_DB_PASSWORD=password, POSTGRES_DB='ancore', POSTGRES_USER='postgres')
        result = subprocess.run(['sh', settings.BASE_DIR / 'deploy/postgres/init.sh'],
                                env=env, text=True, capture_output=True, check=True, timeout=5)
        self.assertNotIn(password, result.stdout + result.stderr)
        self.assertIn(r'\getenv app_password ANCORE_DB_PASSWORD', result.stdout)
        self.assertIn("PASSWORD :'app_password'", result.stdout)

    def test_only_empty_lines_generate_secrets(self):
        password = b'!#$="&~-' * 32
        result = self.configure(lines((b'', password, b'', VALUES[3])))
        self.assertEqual(result.returncode, 0, result.stderr)
        django, postgres, admin, office = self.read_secrets()
        self.assertEqual((postgres, office), (password, VALUES[3]))
        for generated in (django, admin):
            self.assertRegex(generated, rb'^[0-9a-f]{96}$')
            self.assertNotIn(generated, result.stdout + result.stderr)
        self.assertNotEqual(django, admin)

    def test_four_empty_lines_generate_four_independent_secrets(self):
        self.assertEqual(self.configure(b'\n' * 4).returncode, 0)
        values = self.read_secrets()
        self.assertEqual(len(set(values)), 4)
        for value in values:
            self.assertRegex(value, rb'^[0-9a-f]{96}$')

    def assert_rejected(self, data):
        result = self.configure(data)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Nieprawidłowe sekrety.', result.stderr.decode())
        self.assertEqual(list(self.deploy.glob('.env*')), [])

    def test_requires_exactly_four_lf_terminated_lines(self):
        valid = lines(VALUES)
        for data in (b'', lines(VALUES[:3]), valid[:-1], valid + b'\n', valid + b'extra', valid.replace(b'\n', b'\r\n')):
            with self.subTest(length=len(data)):
                self.assert_rejected(data)

    def test_rejects_short_overlong_duplicate_and_insecure_values(self):
        for index, value in enumerate(VALUES):
            with self.subTest(key=KEYS[index]):
                self.assert_rejected(lines((*VALUES[:index], value[:-1], *VALUES[index + 1:])))
        self.assert_rejected(lines((b'D' * 257, *VALUES[1:])))
        self.assert_rejected(lines((b'django-insecure-' + VALUES[0], *VALUES[1:])))
        self.assert_rejected(lines((VALUES[0], VALUES[1], VALUES[1], VALUES[3])))

    def test_rejects_unsafe_characters_and_malformed_utf8(self):
        for char in (b' ', b"'", b'\\', b'\0', b'\t', b'\x7f', 'ą'.encode(), b'\xff'):
            with self.subTest(char=char):
                self.assert_rejected(lines((*VALUES[:3], VALUES[3] + char)))

    def test_first_install_forms_never_overwrite_an_existing_or_legacy_configuration(self):
        self.assertEqual(self.configure().returncode, 0)
        original = self.env.read_bytes()
        for path in (self.env, self.deploy / '.env.production'):
            if path != self.env:
                self.env.rename(path)
            for flag, values in (('--secrets-stdin', VALUES), ('--services-stdin', SERVICES)):
                with self.subTest(path=path.name, flag=flag):
                    result = self.configure(lines(values), flag)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn('Konfiguracja już istnieje.', result.stderr.decode())
                    self.assertEqual(path.read_bytes(), original)
                    self.assertEqual(list(self.deploy.glob('.env*')), [path])

    def test_new_configuration_defaults_match_across_all_three_entry_points(self):
        for flag, data in (('', None), ('--secrets-stdin', b'\n' * 4), ('--services-stdin', b'\n' * 14)):
            with self.subTest(flag=flag):
                result = self.configure(data, flag)
                self.assertEqual(result.returncode, 0, result.stderr)
                config = self.read_config()
                self.assertEqual({key: config[key] for key in DEFAULTS}, DEFAULTS)
                self.assertNotIn('ONLYOFFICE_TAG', config)
                for value in self.read_secrets():
                    self.assertRegex(value, rb'^[0-9a-f]{96}$')
                self.env.unlink()

    def test_service_fields_follow_the_form_order_and_survive_reinstallation(self):
        result = self.configure(lines(SERVICES), '--services-stdin')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.read_secrets(), VALUES)
        config = self.read_config()
        expected = {
            'DJANGO_PORT': '1024', 'WEB_WORKERS': '32', 'WEB_THREADS': '64',
            'POSTGRES_DB': 'test_db', 'POSTGRES_PORT': '65535', 'POSTGRES_USER': 'app_1',
            'POSTGRES_ADMIN_USER': '_admin', 'ONLYOFFICE_CALLBACK_PORT': '9081',
            'ONLYOFFICE_SHM_MB': '4096', 'ONLYOFFICE_IMAGE': 'onlyoffice/documentserver:10.1-RC_2',
        }
        self.assertEqual({key: config[key] for key in expected}, expected)
        self.assertNotIn('ONLYOFFICE_TAG', config)
        original = self.env.read_bytes()
        self.assertEqual(self.configure().returncode, 0)
        self.assertEqual(self.env.read_bytes(), original)

    def test_service_fields_reject_invalid_values_without_writing(self):
        bad_values = {
            0: (b'django-insecure-' + VALUES[0],),
            1: (b'1023', b'65536', b'8 000'),
            2: (b'0', b'33'),
            3: (b'0', b'65'),
            4: (b'postgres', b'template0', b'template1', b'pg_system', b'db-name', b'a' * 64),
            5: (b'1023', b'65536'),
            6: (b'_admin', b'public', b'current_role', b'session_user', b'pg_test', b'2app', b'App'),
            7: (b'too_short',),
            8: (b'none', b'current_user', b'app_1', b'pg_root'),
            9: (VALUES[1],),
            10: (b'J' * 31,),
            11: (b'1023', b'65536'),
            12: (b'127', b'4097', b'512M'),
            13: (b'.tag', b'-tag', b'other/image:10', b'a' * 129, b'\xff'),
        }
        for index, invalid in bad_values.items():
            for value in invalid:
                with self.subTest(field=index, length=len(value)):
                    data = lines((*SERVICES[:index], value, *SERVICES[index + 1:]))
                    result = self.configure(data, '--services-stdin')
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn('Błąd:', result.stderr.decode())
                    self.assertEqual(list(self.deploy.glob('.env*')), [])

    def test_partial_forms_check_the_effective_database_roles_including_defaults(self):
        values = [b''] * 14
        values[6] = b'postgres'
        self.assertNotEqual(self.configure(lines(values), '--services-stdin').returncode, 0)
        self.assertFalse(self.env.exists())
        values[8] = b'root_db'
        values[10] = VALUES[3]
        result = self.configure(lines(values), '--services-stdin')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.read_config()['POSTGRES_ADMIN_USER'], 'root_db')
        self.assertEqual(self.read_secrets()[3], VALUES[3])
        self.assertRegex(self.read_secrets()[0], rb'^[0-9a-f]{96}$')

    def test_runtime_requires_existing_configuration_and_preserves_credentials_and_custom_image(self):
        data = lines((b'9000', b'1', b'1', b'5433', b'8082', b'128', b''))
        self.assertNotEqual(self.configure(data, '--runtime-stdin').returncode, 0)
        self.assertFalse(self.env.exists())
        self.assertEqual(self.configure(lines(SERVICES), '--services-stdin').returncode, 0)
        self.env.write_text(self.env.read_text().replace('onlyoffice/documentserver', 'registry.example/office'))
        before = self.read_config()
        result = self.configure(data, '--runtime-stdin')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.read_config(), {
            **before, 'DJANGO_PORT': '9000', 'WEB_WORKERS': '1', 'WEB_THREADS': '1', 'POSTGRES_PORT': '5433',
            'ONLYOFFICE_CALLBACK_PORT': '8082', 'ONLYOFFICE_SHM_MB': '128',
        })
        before = self.read_config()
        result = self.configure(b'\n' * 6 + b'11.0\n', '--runtime-stdin')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.read_config(), {**before, 'ONLYOFFICE_IMAGE': 'onlyoffice/documentserver:11.0'})
        self.assertEqual(self.read_secrets(), VALUES)

    def test_runtime_migrates_a_legacy_configuration_using_previous_values_and_defaults(self):
        legacy = self.deploy / '.env.production'
        original = {
            'ANCORE_PROJECT': 'old-project', 'ANCORE_RELEASE': 'v1', 'WEB_WORKERS': '6',
            'ONLYOFFICE_IMAGE': 'registry.example/office:legacy',
            **{key: f'old-{key}' for key in KEYS},
        }
        legacy.write_text(''.join(f"{key}='{value}'\n" for key, value in original.items()))
        result = self.configure(b'\n' * 7, '--runtime-stdin')
        self.assertEqual(result.returncode, 0, result.stderr)
        config = self.read_config()
        expected = {**DEFAULTS, **original}
        self.assertEqual({key: config[key] for key in expected}, expected)
        self.assertEqual(self.env.stat().st_mode & 0o777, 0o600)

    def test_invalid_runtime_fields_cannot_change_existing_settings_or_disclose_secrets(self):
        self.assertEqual(self.configure(lines(SERVICES), '--services-stdin').returncode, 0)
        original = self.env.read_bytes()
        for index, value in enumerate((b'80', b'33', b'-1', b'app_user', b'65536', b'0', b'other/image')):
            with self.subTest(field=index):
                fields = [b''] * 7
                fields[index] = value
                result = self.configure(lines(fields), '--runtime-stdin')
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.env.read_bytes(), original)
                for secret in VALUES:
                    self.assertNotIn(secret, result.stdout + result.stderr)

    def test_service_and_runtime_forms_require_exactly_14_and_7_lf_terminated_lines(self):
        for flag, count in (('--services-stdin', 14), ('--runtime-stdin', 7)):
            if flag == '--runtime-stdin':
                self.assertEqual(self.configure(lines(SERVICES), '--services-stdin').returncode, 0)
            original = self.env.read_bytes() if self.env.exists() else None
            for data in (b'\n' * (count - 1), b'\n' * (count - 1) + b'10.0', b'\n' * (count + 1), b'\r\n' * count):
                with self.subTest(flag=flag, length=len(data)):
                    result = self.configure(data, flag)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(self.env.read_bytes() if self.env.exists() else None, original)
