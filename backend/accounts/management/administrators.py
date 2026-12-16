"""Administrator rules shared by installation and server management."""
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import CommandError
from django.db import DEFAULT_DB_ALIAS, IntegrityError, transaction

from accounts.models import User


IDENTITY_FIELDS = ('email', 'username', 'first_name', 'last_name')


def administrators(database=DEFAULT_DB_ALIAS):
    return User.objects.using(database).filter(is_staff=True, is_superuser=True)


def usable_administrator(user):
    return user.is_active and bool(user.password) and user.has_usable_password()


def create_administrator(identity, password, database=DEFAULT_DB_ALIAS):
    manager = User.objects.db_manager(database)
    candidate = User(**identity, is_active=True, is_staff=True, is_superuser=True)
    candidate._state.db = database
    try:
        # Check uniqueness separately on the database selected by the installer.
        candidate.full_clean(exclude=('password',), validate_unique=False, validate_constraints=False)
        validate_password(password, candidate)
    except ValidationError as error:
        raise CommandError(
            'Nieprawidłowe dane administratora. Sprawdź e-mail, nazwę, imię, nazwisko i siłę hasła.'
        ) from error

    values = {field: getattr(candidate, field) for field in IDENTITY_FIELDS}
    try:
        with transaction.atomic(using=database):
            if manager.filter(email__iexact=values['email']).exists() or manager.filter(username=values['username']).exists():
                raise IntegrityError
            manager.create_superuser(password=password, **values)
    except IntegrityError as error:
        raise CommandError(
            'E-mail lub nazwa administratora są już używane. Istniejące konto pozostało bez zmian.'
        ) from error
