"""The server domain editor must keep other installer settings and recovery data intact."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from django.conf import settings
from django.test import SimpleTestCase


OVERRIDE = b'''# private-comment
services:
  backend:
    environment:
      ALLOWED_HOSTS: "${ANCORE_HOST:?},localhost,one.example.org,two.example.org"

      CSRF_TRUSTED_ORIGINS: "${ANCORE_PUBLIC_URL:?},https://one.example.org,https://two.example.org"
'''
VOLUMES = b'volumes:\n  private:\n    name: recovered-private\n'


class InstallerDomainTests(SimpleTestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.deploy = Path(directory.name) / 'deploy'
        self.script = self.deploy / 'cli/configure.py'
        self.script.parent.mkdir(parents=True)
        shutil.copyfile(settings.BASE_DIR / 'deploy/cli/configure.py', self.script)
        self.env = self.deploy / '.env'
        self.recovery = self.deploy / 'compose.recovery.yaml'
        self.backups = self.deploy / 'backups'
        self.configure('192.0.2.10', '8080', '--secrets-stdin', data=b'\nprivate-test-secret\n\n\n')

    def configure(self, *args, data=b'', success=True):
        result = subprocess.run([sys.executable, self.script, *args], input=data, capture_output=True, timeout=10)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        for value in (b'private-test-secret', b'private-comment', b'private-input'):
            self.assertNotIn(value, result.stdout + result.stderr)
        return result.stdout

    def test_edit_replaces_both_lists_and_preserves_every_other_line(self):
        original = self.env.read_bytes() + b'# private-comment\r\nCUSTOM="a$b"\r\n'
        self.env.write_bytes(original)
        data = b' HTTPS://One.Example.ORG/, two-2.example.org, ONE.example.org, shop.xn--p1ai \n'
        self.configure('--domains-stdin', data=data)
        self.assertEqual(self.env.read_bytes(), original + (
            b"ANCORE_DOMAINS='one.example.org,two-2.example.org,shop.xn--p1ai'\n"
            b"ANCORE_DOMAIN_ORIGINS='https://one.example.org,https://two-2.example.org,https://shop.xn--p1ai'\n"
        ))
        self.assertEqual(self.env.stat().st_mode & 0o777, 0o600)
        self.configure('--domains-stdin', data=b'new.example.org\n')
        self.assertEqual(self.env.read_bytes(), original + (
            b"ANCORE_DOMAINS='new.example.org'\nANCORE_DOMAIN_ORIGINS='https://new.example.org'\n"
        ))
        self.configure('--domains-stdin', data=b'\n')
        self.assertEqual(self.env.read_bytes(), original)

    def test_reinstall_keeps_domains_and_recomputes_origins_for_legacy_files(self):
        self.configure('--domains-stdin', data=b'one.example.org\n')
        expected = self.env.read_bytes()
        self.configure('192.0.2.10', '8080')
        self.assertEqual(self.env.read_bytes(), expected)
        legacy = self.deploy / '.env.production'
        self.env.rename(legacy)
        legacy.write_bytes(expected.replace(b'https://one.example.org', b'https://obsolete.example.org'))
        self.configure('192.0.2.11', '8080', '--runtime-stdin', data=b'\n' * 7)
        self.assertEqual(self.env.read_bytes(), expected.replace(b'192.0.2.10', b'192.0.2.11'))

    def test_rejects_missing_or_incomplete_deployment_without_replacing_files(self):
        legacy = self.deploy / '.env.production'
        self.env.rename(legacy)
        original = legacy.read_bytes()
        self.configure('--domains-stdin', data=b'one.example.org\n', success=False)
        self.assertFalse(self.env.exists())
        self.assertEqual(legacy.read_bytes(), original)
        for key in (b'SECRET_KEY', b'ANCORE_PROJECT', b'ANCORE_HTTP_PORT', b'ANCORE_PUBLIC_URL', b'ANCORE_HOST'):
            with self.subTest(key=key):
                incomplete = original.replace(key, b'MISSING')
                self.env.write_bytes(incomplete)
                self.configure('--domains-stdin', data=b'one.example.org\n', success=False)
                self.assertEqual(self.env.read_bytes(), incomplete)

    def test_one_lf_terminated_ascii_list_of_exact_domain_names(self):
        longest = (b'a' * 63 + b'.') * 3 + b'b' * 61
        self.configure('--domains-stdin', data=longest.ljust(4096) + b'\n')
        original = self.env.read_bytes()
        for data in (
            b'', b'example.org', b'example.org\r\n', b'example.org\n\n', b'example.org\nprivate-input\n',
            b'a' * 64 + b'.org\n', longest + b'b\n', longest.ljust(4097) + b'\n', b'example.org,\n',
            b'\xff.org\n', b'\texample.org\n', b'*.example.org\n', b'.example.org\n', b'example.org.\n',
            b'http://example.org\n', b'login:private-input@example.org\n', b'example.org:443\n',
            b'example.org/path\n', b'example.org//\n', b'example.org?x\n', b'example.org#x\n',
            b'localhost\n', b'127.0.0.1\n', b'[::1]\n', b'example.org, bad..org\n',
            b'-example.org\n', b'bad-.org\n', b'bad_name.org\n', b'shop.p2\n', b'shop.xn--\n',
            b"bad'.org\n", b'${ANCORE_HOST}.org\n',
        ):
            with self.subTest(data=data[:30]):
                self.configure('--domains-stdin', data=data, success=False)
                self.assertEqual(self.env.read_bytes(), original)

    def test_read_only_then_migrate_exact_domain_override_with_private_backup(self):
        self.recovery.write_bytes(OVERRIDE)
        self.assertEqual(self.configure('--read-domains'), b'ANCORE_DOMAINS=one.example.org,two.example.org\n')
        self.assertEqual(self.recovery.read_bytes(), OVERRIDE)
        self.assertFalse(self.backups.exists())
        self.configure('--domains-stdin', data=b'one.example.org\n')
        self.assertFalse(self.recovery.exists())
        self.assertIn(b"ANCORE_DOMAINS='one.example.org'", self.env.read_bytes())
        self.assertNotIn(b'two.example.org', self.env.read_bytes())
        self.recovery.write_bytes(OVERRIDE)
        self.configure('--domains-stdin', data=b'\n')
        self.assertNotIn(b'ANCORE_DOMAIN', self.env.read_bytes())
        copies = list(self.backups.iterdir())
        self.assertEqual(len(copies), 2)
        for copy in copies:
            self.assertEqual(copy.read_bytes(), OVERRIDE)
            self.assertEqual(copy.stat().st_mode & 0o777, 0o600)

    def test_volume_mappings_remain_in_use_and_mixed_overrides_block_edits(self):
        self.recovery.write_bytes(VOLUMES)
        self.configure('--domains-stdin', data=b'example.org\n')
        self.assertEqual(self.recovery.read_bytes(), VOLUMES)
        original = self.env.read_bytes()
        for content in (
            OVERRIDE + VOLUMES, OVERRIDE.replace(b'https://one.', b'https://foreign.'),
            OVERRIDE.replace(b'one.example.org', b'*.example.org'),
            OVERRIDE.replace(b'localhost,', b''), OVERRIDE.replace(b'backend:', b'web:'),
            b'services:\n  backend:\n    environment: ["ALLOWED_HOSTS=private-input"]\n',
        ):
            with self.subTest(content=content):
                self.recovery.write_bytes(content)
                self.configure('--read-domains', success=False)
                self.configure('--domains-stdin', data=b'\n', success=False)
                self.assertEqual(self.recovery.read_bytes(), content)
                self.assertEqual(self.env.read_bytes(), original)
                self.assertFalse(self.backups.exists())

    def test_domain_migration_requires_a_safe_backup_before_any_change(self):
        self.recovery.write_bytes(OVERRIDE)
        original = self.env.read_bytes()
        destination = self.deploy / 'other'
        destination.mkdir()
        self.backups.symlink_to(destination, target_is_directory=True)
        self.configure('--domains-stdin', data=b'example.org\n', success=False)
        self.assertEqual(self.env.read_bytes(), original)
        self.assertEqual(self.recovery.read_bytes(), OVERRIDE)
        self.assertEqual(list(destination.iterdir()), [])
