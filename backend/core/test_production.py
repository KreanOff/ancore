"""Access and lifecycle guarantees introduced by the production deployment."""
import json
import os
import re
import runpy
import shutil
import subprocess
import sys
from unittest.mock import patch

from django.conf import settings
from django.db import DatabaseError
from django.core.exceptions import DisallowedHost, ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings
from django.test.client import encode_multipart

from core.health import readiness
from core.hosts import ServerAddressMiddleware
from core.upload_validation import DEFAULT_ATTACHMENT_MAX_SIZE
from documents.forms import MultipleFileField


class ProductionConfigurationTests(SimpleTestCase):
    def test_internal_service_settings_and_legacy_defaults(self):
        deploy = settings.BASE_DIR / 'deploy'
        if shutil.which('docker-compose'):
            compose = ['docker-compose']
        elif shutil.which('docker') and not subprocess.run(
                ['docker', 'compose', 'version'], capture_output=True, timeout=10).returncode:
            compose = ['docker', 'compose']
        else:
            self.skipTest('Test konfiguracji usług wymaga Docker Compose.')

        # Render the model without starting a daemon or loading real credentials.
        env = dict(PATH=os.environ['PATH'], HOME=os.path.expanduser('~'), ANCORE_HTTP_PORT='8090',
                   ANCORE_HOST='192.0.2.10', ANCORE_PUBLIC_URL='http://192.0.2.10:8090',
                   SECRET_KEY='test-django', POSTGRES_PASSWORD='test-app',
                   POSTGRES_ADMIN_PASSWORD='test-admin', ONLYOFFICE_JWT_SECRET='test-office')
        defaults = dict(DJANGO_PORT='8000', WEB_WORKERS='2', WEB_THREADS='4', POSTGRES_PORT='5432',
                        POSTGRES_DB='ancore', POSTGRES_USER='ancore', POSTGRES_ADMIN_USER='postgres',
                        ONLYOFFICE_CALLBACK_PORT='8081', ONLYOFFICE_SHM_MB='256')
        custom = dict(DJANGO_PORT='8678', WEB_WORKERS='3', WEB_THREADS='5', POSTGRES_PORT='6543',
                      POSTGRES_DB='team_db', POSTGRES_USER='team_app', POSTGRES_ADMIN_USER='team_admin',
                      ONLYOFFICE_CALLBACK_PORT='8888', ONLYOFFICE_SHM_MB='384',
                      ANCORE_DOMAINS='app.example.org,team.example.org',
                      ANCORE_DOMAIN_ORIGINS='https://app.example.org,https://team.example.org')
        for overrides in ({}, custom):
            with self.subTest(overrides=overrides):
                expected = defaults | overrides
                result = subprocess.run(
                    [*compose, '--env-file', os.devnull, '-f', deploy / 'compose.yaml', 'config', '--format', 'json'],
                    env=env | overrides, capture_output=True, text=True, timeout=15)
                self.assertEqual(result.returncode, 0, result.stderr)
                services = json.loads(result.stdout)['services']
                web = services['web']
                backend = services['backend']['environment']
                self.assertEqual(backend['ALLOWED_HOSTS'], '192.0.2.10,localhost' + (
                    ',app.example.org,team.example.org' if overrides else ''))
                self.assertEqual(backend['CSRF_TRUSTED_ORIGINS'], 'http://192.0.2.10:8090' + (
                    ',https://app.example.org,https://team.example.org' if overrides else ''))
                self.assertEqual(backend['ALLOW_IP_HOSTS'], 'false')
                self.assertEqual(backend['DEBUG'], 'false')
                postgres = services['postgres']
                db = postgres['environment']
                self.assertEqual([name for name, service in services.items() if service.get('ports')], ['web'])
                self.assertEqual(web['ports'][0]['target'], 80)
                self.assertEqual(web['environment']['DJANGO_PORT'], expected['DJANGO_PORT'])
                callback = expected['ONLYOFFICE_CALLBACK_PORT']
                self.assertEqual(web['environment']['ONLYOFFICE_CALLBACK_PORT'], callback)
                self.assertIn(f'http://127.0.0.1:{callback}/health/ready/', web['healthcheck']['test'])
                self.assertEqual(backend['ONLYOFFICE_ANCORE_URL'], f'http://web:{callback}')
                self.assertEqual(backend['ONLYOFFICE_INTERNAL_URL'], 'http://onlyoffice')
                self.assertEqual(int(services['onlyoffice']['shm_size']), int(expected['ONLYOFFICE_SHM_MB']) * 1024**2)
                self.assertEqual(services['onlyoffice']['environment']['JWT_SECRET'], backend['ONLYOFFICE_JWT_SECRET'])
                self.assertEqual(backend['FILE_STORAGE_ADDRESS'], 'storage:8000')
                self.assertNotIn('DJANGO_PORT', services['storage'].get('environment', {}))
                with patch.dict(os.environ, backend, clear=True):
                    gunicorn = runpy.run_path(deploy / 'backend/gunicorn.conf.py')
                self.assertEqual(gunicorn['bind'], '0.0.0.0:' + expected['DJANGO_PORT'])
                self.assertEqual(gunicorn['workers'], int(expected['WEB_WORKERS']))
                self.assertEqual(gunicorn['threads'], int(expected['WEB_THREADS']))
                self.assertEqual(postgres['command'], ['postgres', '-p', expected['POSTGRES_PORT']])
                self.assertEqual(db['PGPORT'], expected['POSTGRES_PORT'])
                self.assertEqual(db['POSTGRES_DB'], expected['POSTGRES_DB'])
                self.assertEqual(db['POSTGRES_USER'], expected['POSTGRES_ADMIN_USER'])
                self.assertEqual(db['POSTGRES_PASSWORD'], env['POSTGRES_ADMIN_PASSWORD'])
                self.assertEqual(db['ANCORE_DB_USER'], expected['POSTGRES_USER'])
                self.assertEqual(db['ANCORE_DB_PASSWORD'], env['POSTGRES_PASSWORD'])
                self.assertEqual(backend['DB_NAME'], db['POSTGRES_DB'])
                self.assertEqual(backend['DB_USER'], db['ANCORE_DB_USER'])
                self.assertEqual(backend['DB_PASSWORD'], db['ANCORE_DB_PASSWORD'])
                self.assertEqual(backend['DB_PORT'], db['PGPORT'])
                for key in ('POSTGRES_DB', 'POSTGRES_USER', 'PGPORT'):
                    self.assertIn(db[key], postgres['healthcheck']['test'])

    @override_settings(MAX_ATTACHMENT_SIZE=DEFAULT_ATTACHMENT_MAX_SIZE, DATA_UPLOAD_MAX_MEMORY_SIZE=20 * 1024 * 1024)
    def test_public_proxy_accepts_maximum_file_batch_with_multipart_overhead(self):
        template = (settings.BASE_DIR / 'deploy/web/nginx.conf').read_text()
        public_server = re.split(r'\nserver\s*\{', template)[1]
        limit = re.search(r'client_max_body_size\s+(\d+)([kmg]?)\s*;', public_server)
        self.assertIsNotNone(limit)
        proxy_bytes = int(limit[1]) * {'': 1, 'k': 1024, 'm': 1024**2, 'g': 1024**3}[limit[2]]

        # Discover the batch boundary through the same field used by Drive/Office.
        field = MultipleFileField()
        files = []
        for number in range(1, 101):
            candidate = SimpleUploadedFile(f'{number}-' + 'ą' * 240 + '.pdf', b'%PDF-1.7\n')
            try:
                field.clean([*files, candidate])
            except ValidationError:
                break
            files.append(candidate)
        else:
            self.fail('The upload field must bound the number of files.')
        self.assertTrue(files)

        body = encode_multipart('ancore-upload-boundary', {'files': files, 'csrfmiddlewaretoken': 'x' * 64})
        multipart_overhead = len(body) - sum(file.size for file in files)
        self.assertGreater(multipart_overhead, 0)
        required_bytes = (len(files) * settings.MAX_ATTACHMENT_SIZE
                          + settings.DATA_UPLOAD_MAX_MEMORY_SIZE + multipart_overhead)
        self.assertGreaterEqual(proxy_bytes, required_bytes)

    def test_production_paths_and_proxy_header_are_configurable(self):
        environment = {**os.environ, 'DEBUG': 'false', 'SECRET_KEY': 'test-secret-' * 8,
                       'ALLOWED_HOSTS': 'example.test', 'TRUST_PROXY_HEADERS': 'true',
                       'MEDIA_ROOT': '/data/media', 'PRIVATE_DOCUMENT_ROOT': '/data/private',
                       'STATIC_ROOT': '/data/static', 'FILE_UPLOAD_TEMP_DIR': '/data/tmp',
                       'SESSION_COOKIE_SECURE': 'true', 'CSRF_COOKIE_SECURE': 'true',
                       'SECURE_SSL_REDIRECT': 'true',
                       'PYTHONPATH': str(settings.BACKEND_DIR)}
        code = ('from ancore import settings as s; '
                'assert str(s.MEDIA_ROOT)=="/data/media"; '
                'assert str(s.PRIVATE_DOCUMENT_ROOT)=="/data/private"; '
                'assert str(s.STATIC_ROOT)=="/data/static"; '
                'assert s.FILE_UPLOAD_TEMP_DIR=="/data/tmp"; '
                'assert s.SECURE_PROXY_SSL_HEADER==("HTTP_X_FORWARDED_PROTO","https"); '
                'assert not s.DEBUG and s.SESSION_COOKIE_SECURE')
        result = subprocess.run([sys.executable, '-c', code], env=environment, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_production_file_fields_use_internal_storage(self):
        environment = {**os.environ, 'DEBUG': 'false', 'SECRET_KEY': 'test-secret-' * 8,
                       'ALLOWED_HOSTS': 'example.test', 'DJANGO_SETTINGS_MODULE': 'ancore.settings',
                       'FILE_STORAGE_ADDRESS': 'storage:8000', 'PYTHONPATH': str(settings.BACKEND_DIR)}
        code = '''
import django
django.setup()
from django.contrib.auth import get_user_model
from django.contrib.staticfiles.storage import StaticFilesStorage, staticfiles_storage
from django.core.files.storage import default_storage
from core.file_storage import RemoteFileStorage
from documents.models import Document, DocumentLibrary, DocumentVersion, WorkspaceDocument
from spaces.models import Space, SpaceTaskFile
from workplaces.models import Workplace

private_fields = ((Space, 'avatar_photo'), (SpaceTaskFile, 'file'), (Document, 'file'),
                  (WorkspaceDocument, 'file'), (DocumentVersion, 'file'), (DocumentLibrary, 'photo'))
for model, field in private_fields:
    storage = model._meta.get_field(field).storage
    assert isinstance(storage, RemoteFileStorage), (model, field)
    assert (storage.address, storage.scope) == ('storage:8000', 'private'), (model, field)

user = get_user_model()
for model, field in ((user, 'profile_photo'), (user, 'profile_banner'), (Workplace, 'workplace_photo')):
    assert model._meta.get_field(field).storage is default_storage, (model, field)
assert isinstance(default_storage, RemoteFileStorage)
assert (default_storage.address, default_storage.scope) == ('storage:8000', 'media')
assert isinstance(staticfiles_storage, StaticFilesStorage)
'''
        result = subprocess.run([sys.executable, '-c', code], env=environment, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_readiness_failure_hides_database_details(self):
        with patch('core.health.connection') as connection:
            connection.cursor.side_effect = DatabaseError('private connection details')
            response = readiness(RequestFactory().get('/health/ready/'))
        self.assertEqual(response.status_code, 503)
        self.assertNotIn(b'private', response.content)


@override_settings(ALLOW_IP_HOSTS=True, ALLOWED_HOSTS=['*'])
class ServerAddressTests(SimpleTestCase):
    def test_address_mode_accepts_server_ips_and_localhost(self):
        middleware = ServerAddressMiddleware(lambda request: HttpResponse('ok'))
        for host in ('192.0.2.10:8080', '127.0.0.1:8080', 'localhost:8080', '[2001:db8::1]:8080'):
            with self.subTest(host=host):
                self.assertEqual(middleware(RequestFactory().get('/', HTTP_HOST=host)).status_code, 200)

    def test_address_mode_rejects_unconfigured_domains_and_invalid_hosts(self):
        middleware = ServerAddressMiddleware(lambda request: HttpResponse('ok'))
        for host in ('attacker.example:8080', '999.999.999.999:8080', 'user@192.0.2.10:8080'):
            with self.subTest(host=host), self.assertRaises(DisallowedHost):
                middleware(RequestFactory().get('/', HTTP_HOST=host))
