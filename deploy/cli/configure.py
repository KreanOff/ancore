#!/usr/bin/env python3
"""Save the server address and read optional service settings from a private pipe."""
import ipaddress
import os
from pathlib import Path
import re
import secrets
import sys
import tempfile


DEPLOY = Path(__file__).resolve().parents[1]
RECOVERY = DEPLOY / 'compose.recovery.yaml'
CONFIG_HEADER = '# Ancore — wdrożenie HTTP. Plik zawiera prywatne sekrety.\n'
SECRET_MIN_LENGTHS = {
    'SECRET_KEY': 50,
    'POSTGRES_PASSWORD': 16,
    'POSTGRES_ADMIN_PASSWORD': 16,
    'ONLYOFFICE_JWT_SECRET': 32,
}
SECRET_KEYS = tuple(SECRET_MIN_LENGTHS)
SECRET_MAX_LENGTH = 256
DOMAIN_LIST_LIMIT = 4096
DOMAIN_LABEL = re.compile(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?')
DOMAIN_TLD = re.compile(r'[a-z]{2,63}|xn--[a-z0-9-]+')
# The order is also the --services-stdin protocol used by the terminal wizard.
SERVICE_DEFAULTS = {
    'SECRET_KEY': '',
    'DJANGO_PORT': '8000',
    'WEB_WORKERS': '2',
    'WEB_THREADS': '4',
    'POSTGRES_DB': 'ancore',
    'POSTGRES_PORT': '5432',
    'POSTGRES_USER': 'ancore',
    'POSTGRES_PASSWORD': '',
    'POSTGRES_ADMIN_USER': 'postgres',
    'POSTGRES_ADMIN_PASSWORD': '',
    'ONLYOFFICE_JWT_SECRET': '',
    'ONLYOFFICE_CALLBACK_PORT': '8081',
    'ONLYOFFICE_SHM_MB': '256',
    'ONLYOFFICE_TAG': '10.0',
}
NUMBER_RANGES = {
    'DJANGO_PORT': (1024, 65535),
    'WEB_WORKERS': (1, 32),
    'WEB_THREADS': (1, 64),
    'POSTGRES_PORT': (1024, 65535),
    'ONLYOFFICE_CALLBACK_PORT': (1024, 65535),
    'ONLYOFFICE_SHM_MB': (128, 4096),
}
RUNTIME_FIELDS = (*NUMBER_RANGES, 'ONLYOFFICE_TAG')
INPUT_FIELDS = {
    '--secrets-stdin': SECRET_KEYS,
    '--services-stdin': tuple(SERVICE_DEFAULTS),
    '--runtime-stdin': RUNTIME_FIELDS,
}
EXISTING_CONFIG = 'Konfiguracja już istnieje. Zachowano dotychczasowe sekrety.'


def read_form(stream, fields):
    # Read bytes so that CRLF cannot be silently converted to LF. Never put
    # the input or a decoder exception into the installer's error output.
    error = 'Nieprawidłowe sekrety.' if fields == SECRET_KEYS else 'Nieprawidłowe ustawienia usług.'
    values = {}
    for key in fields:
        line = stream.readline(SECRET_MAX_LENGTH + 2)
        if not line.endswith(b'\n') or len(line) > SECRET_MAX_LENGTH + 1:
            raise ValueError(f'{error} Pole {key} wymaga linii do {SECRET_MAX_LENGTH} znaków zakończonej LF.')
        if line != b'\n':
            values[key] = line[:-1].decode('utf-8', errors='replace')
    if stream.read(1):
        raise ValueError(f'{error} Wymagana liczba linii to {len(fields)}.')
    return values


def validate_secrets(values):
    seen = set()
    for key, minimum in SECRET_MIN_LENGTHS.items():
        value = values[key]
        if not value:
            continue
        if not value.isascii() or not value.isprintable() or any(char in value for char in " '\\"):
            raise ValueError(f'Nieprawidłowe sekrety. {key} zawiera niedozwolony znak.')
        if not minimum <= len(value) <= SECRET_MAX_LENGTH:
            raise ValueError(f'Nieprawidłowe sekrety. Długość {key} musi wynosić od {minimum} do {SECRET_MAX_LENGTH} znaków.')
        if key == 'SECRET_KEY' and value.startswith('django-insecure-'):
            raise ValueError('Nieprawidłowe sekrety. SECRET_KEY ma niedozwolony prefiks.')
        if value in seen:
            raise ValueError('Nieprawidłowe sekrety. Każda wartość musi być inna.')
        seen.add(value)


def validate_runtime(values):
    for key, (minimum, maximum) in NUMBER_RANGES.items():
        if key not in values:
            continue
        value = values[key]
        if not re.fullmatch(r'[0-9]+', value) or not minimum <= int(value) <= maximum:
            raise ValueError(f'Podaj liczbę od {minimum} do {maximum} w polu {key}.')
        values[key] = str(int(value))
    if 'ONLYOFFICE_TAG' in values and not re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}', values['ONLYOFFICE_TAG']):
        raise ValueError('Nieprawidłowy tag obrazu ONLYOFFICE.')


def validate_postgres(values):
    for key in ('POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_ADMIN_USER'):
        name = values[key]
        if not re.fullmatch(r'[a-z_][a-z0-9_]{0,62}', name) or name.startswith('pg_'):
            raise ValueError(f'Nieprawidłowa nazwa w polu {key}.')
        if key == 'POSTGRES_DB':
            reserved = ('postgres', 'template0', 'template1')
        else:
            reserved = ('public', 'none', 'current_user', 'session_user', 'current_role')
        if name in reserved:
            raise ValueError(f'Nazwa w polu {key} jest zarezerwowana przez PostgreSQL.')
    if values['POSTGRES_USER'] == values['POSTGRES_ADMIN_USER']:
        raise ValueError('Podaj różne nazwy użytkownika aplikacji i administratora PostgreSQL.')


def read_config(path):
    values = {}
    content = path.read_bytes().decode('utf-8')
    for line in content.splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        key, separator, value = line.partition('=')
        if not separator or not re.fullmatch(r'[A-Z][A-Z0-9_]*', key) or key in values:
            raise ValueError('Nieprawidłowy plik deploy/.env.')
        if len(value) >= 2 and value[0] == value[-1] == "'":
            value = value[1:-1]
        if any(char in value for char in "\r\n'\x00"):
            raise ValueError('Konfiguracja zawiera niedozwolony znak.')
        values[key] = value
    if any(not values.get(key) for key in (*SECRET_KEYS, 'ANCORE_PROJECT')):
        raise ValueError(
            'Istniejąca konfiguracja jest niepełna. Zachowano plik; uzupełnij brakujące sekrety i ANCORE_PROJECT.'
        )
    if not re.fullmatch(r'[a-z0-9][a-z0-9_-]*', values['ANCORE_PROJECT']):
        raise ValueError('Nieprawidłowa nazwa projektu w deploy/.env.')
    return values, content


def server_ip(value):
    try:
        address = ipaddress.IPv4Address(value)
    except ipaddress.AddressValueError as error:
        raise ValueError('Podaj adres IPv4, np. 192.168.1.10, bez http:// i portu.') from error
    if address.is_unspecified or address.is_multicast or str(address) == '255.255.255.255':
        raise ValueError('Podaj adres IPv4 serwera, np. 192.168.1.10.')
    return str(address)


def http_port(value):
    if not re.fullmatch(r'[0-9]{1,5}', value) or not 1 <= int(value) <= 65535:
        raise ValueError('Podaj port od 1 do 65535.')
    return str(int(value))


def write_config(path, config, *, create_only=False, prefix=CONFIG_HEADER):
    content = prefix if prefix.endswith('\n') else prefix + '\n'
    content += ''.join(f"{key}='{value}'\n" for key, value in config.items())
    descriptor, temporary = tempfile.mkstemp(prefix='.env.', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'w', encoding='utf-8') as output:
            output.write(content)
        if create_only:
            # A second installer may have finished while stdin was being read.
            if (path.parent / '.env.production').exists():
                raise ValueError(EXISTING_CONFIG)
            try:
                os.link(temporary, path)
            except FileExistsError:
                raise ValueError(EXISTING_CONFIG) from None
        else:
            os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def domain_settings(value):
    """Derive the trusted HTTPS origins from the same exact hosts Django accepts."""
    if len(value) > DOMAIN_LIST_LIMIT or not value.isascii() or not value.isprintable():
        raise ValueError('Lista domen może zawierać do 4096 drukowalnych znaków ASCII.')
    if not value.strip():
        return {}
    domains = []
    for item in value.split(','):
        name = item.strip().lower().removeprefix('https://').removesuffix('/')
        labels = name.split('.')
        if (len(name) > 253 or len(labels) < 2 or not DOMAIN_TLD.fullmatch(labels[-1])
                or not all(DOMAIN_LABEL.fullmatch(label) for label in labels)):
            raise ValueError('Podaj pełne domeny oddzielone przecinkami, bez portów, ścieżek i symboli wieloznacznych.')
        if name not in domains:
            domains.append(name)
    return {
        'ANCORE_DOMAINS': ','.join(domains),
        'ANCORE_DOMAIN_ORIGINS': ','.join(f'https://{name}' for name in domains),
    }


def domain_override():
    """Recognize only the previous domain-only override. Never rewrite recovery volume mappings."""
    if not RECOVERY.is_file():
        return None
    content = RECOVERY.read_bytes()
    lines = [line for line in content.decode('utf-8').splitlines()
             if line.strip() and not line.lstrip().startswith('#')]
    if not any(re.search(r'\b(ALLOWED_HOSTS|CSRF_TRUSTED_ORIGINS)\b', line) for line in lines):
        return None
    error = ValueError('Niestandardowe ustawienia domen w deploy/compose.recovery.yaml. Zachowano pliki.')
    if RECOVERY.is_symlink() or len(lines) != 5 or lines[:3] != ['services:', '  backend:', '    environment:']:
        raise error
    hosts = '      ALLOWED_HOSTS: "${ANCORE_HOST:?},localhost,'
    origins = '      CSRF_TRUSTED_ORIGINS: "${ANCORE_PUBLIC_URL:?},'
    settings = domain_settings(lines[3].removeprefix(hosts).removesuffix('"'))
    if (not settings or lines[3] != hosts + settings['ANCORE_DOMAINS'] + '"'
            or lines[4] != origins + settings['ANCORE_DOMAIN_ORIGINS'] + '"'):
        raise error
    return settings['ANCORE_DOMAINS'], content


def read_domains():
    override = domain_override()
    if not override:
        raise ValueError('Brak konfiguracji domen w deploy/compose.recovery.yaml.')
    print('ANCORE_DOMAINS=' + override[0])


def configure_domains(stream):
    line = stream.readline(DOMAIN_LIST_LIMIT + 2)
    if not line.endswith(b'\n') or len(line) > DOMAIN_LIST_LIMIT + 1 or stream.read(1):
        raise ValueError('Podaj jedną linię domen do 4096 znaków zakończoną LF.')
    domains = domain_settings(line[:-1].decode('ascii', errors='replace'))
    path = DEPLOY / '.env'
    if not path.is_file():
        raise ValueError('Brak konfiguracji. Najpierw zainstaluj Ancore.')
    existing, content = read_config(path)
    host = server_ip(existing.get('ANCORE_HOST', ''))
    port = http_port(existing.get('ANCORE_HTTP_PORT', ''))
    if existing.get('ANCORE_PUBLIC_URL') != f'http://{host}:{port}':
        raise ValueError('Adres HTTP w deploy/.env jest niezgodny z adresem IP i portem serwera.')
    # Keep unrelated settings verbatim, including quoting of custom values.
    prefix = ''.join(line for line in content.splitlines(keepends=True)
                     if not line.lstrip().startswith(('ANCORE_DOMAINS=', 'ANCORE_DOMAIN_ORIGINS=')))
    override = domain_override()
    if override:
        backups = DEPLOY / 'backups'
        if backups.is_symlink():
            raise ValueError('Nie można zapisać kopii konfiguracji w dowiązaniu deploy/backups.')
        backups.mkdir(mode=0o700, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=backups, prefix=RECOVERY.name + '.', delete=False) as backup:
            backup.write(override[1])
    write_config(path, domains, prefix=prefix)
    if override:
        # Until .env is safely replaced the old settings still take precedence.
        if RECOVERY.is_symlink() or RECOVERY.read_bytes() != override[1]:
            raise ValueError('Plik deploy/compose.recovery.yaml zmienił się w czasie zapisu. Sprawdź ustawienia domen.')
        RECOVERY.unlink()
    print('Zapisano domeny serwera.', flush=True)


def configure(host, port, *, stream=None, fields=()):
    host = server_ip(host)
    port = http_port(port)
    path = DEPLOY / '.env'
    previous = path if path.exists() else DEPLOY / '.env.production'
    existing = {}
    runtime = fields == RUNTIME_FIELDS
    if previous.exists():
        if stream is not None and not runtime:
            raise ValueError(EXISTING_CONFIG)
        existing, _ = read_config(previous)
    elif runtime:
        raise ValueError('Brak konfiguracji. Najpierw zainstaluj Ancore.')
    config = {
        'ANCORE_PROJECT': existing.get('ANCORE_PROJECT', 'ancore-prod'),
        'ANCORE_HOST': host,
        'ANCORE_PUBLIC_URL': f'http://{host}:{port}',
        'ANCORE_HTTP_PORT': port,
    }
    # Older installations have secrets but use implicit service defaults.
    supplied = read_form(stream, fields) if stream is not None else {}
    validate_runtime(supplied)
    settings = {key: existing.get(key, default) for key, default in SERVICE_DEFAULTS.items()}
    settings.update(supplied)
    if not existing:
        validate_secrets(settings)
        validate_postgres(settings)
        for key in SECRET_KEYS:
            if not settings[key]:
                settings[key] = secrets.token_hex(48)
    tag = settings.pop('ONLYOFFICE_TAG')
    if 'ONLYOFFICE_IMAGE' in existing and 'ONLYOFFICE_TAG' not in supplied:
        settings['ONLYOFFICE_IMAGE'] = existing['ONLYOFFICE_IMAGE']
    else:
        settings['ONLYOFFICE_IMAGE'] = f'onlyoffice/documentserver:{tag}'
    config.update(settings)
    config['ANCORE_RELEASE'] = existing.get('ANCORE_RELEASE', 'local')
    config.update(domain_settings(existing.get('ANCORE_DOMAINS', '')))
    write_config(path, config, create_only=stream is not None and not runtime)
    print('Zapisano deploy/.env.', flush=True)


if __name__ == '__main__':
    try:
        if sys.argv[1:] == ['--read-domains']:
            read_domains()
        elif sys.argv[1:] == ['--domains-stdin']:
            configure_domains(sys.stdin.buffer)
        elif len(sys.argv) == 3:
            configure(sys.argv[1], sys.argv[2])
        elif len(sys.argv) == 4 and sys.argv[3] in INPUT_FIELDS:
            configure(sys.argv[1], sys.argv[2], stream=sys.stdin.buffer, fields=INPUT_FIELDS[sys.argv[3]])
        else:
            raise ValueError('Uruchom instalację przez sh ancore-install.sh install.')
    except UnicodeDecodeError:
        sys.exit('Błąd: Nieprawidłowe kodowanie pliku konfiguracji. Wymagany jest UTF-8.')
    except (OSError, ValueError, KeyboardInterrupt) as error:
        sys.exit(f'Błąd: {error or "Przerwano instalację."}')
