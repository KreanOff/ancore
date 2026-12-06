from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase

from workplaces.models import create_workplace_for_user
from workplaces.services import ACTIVE_WORKPLACE_SESSION_KEY, scoped_workplace_app_path

from .models import Dashboard, SavedTaskFilter


class CatalogKeyTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user(username='catalog-keys', email='keys@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Klucze katalogów')

    def setUp(self):
        self.client.force_login(self.owner)
        session = self.client.session
        session[ACTIVE_WORKPLACE_SESSION_KEY] = self.workspace.pk
        session.save()

    def form_url(self, target):
        return scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') + '?' + urlencode({'url': target})

    def test_create_generates_keys_and_resolves_collisions_separately_per_catalog(self):
        for app, create_path, model in (('dashboards', 'create/', Dashboard), ('filters', 'new/', SavedTaskFilter)):
            with self.subTest(app=app):
                scoped = scoped_workplace_app_path(self.workspace, app, create_path)
                for target in (f'/{app}/{create_path}', scoped):
                    response = self.client.post(self.form_url(target), {'name': 'Marketing', 'visibility': 'private'})
                    self.assertEqual(response.status_code, 200)
                keys = model.objects.filter(workplace=self.workspace, name='Marketing').order_by('pk').values_list('key', flat=True)
                self.assertEqual(list(keys), ['MAR', 'MARK'])
                response = self.client.post(self.form_url(scoped), {'name': 'Marketing', 'key': 'mar', 'visibility': 'private'})
                self.assertEqual(response.status_code, 400)
                self.assertContains(response, 'Wolna propozycja: MARKE.', status_code=400)
        self.assertEqual(Dashboard.objects.get(workplace=self.workspace, is_default=True).key, 'PD')

    def test_settings_validate_and_change_keys_while_preserving_the_existing_links(self):
        create = {'owner': self.owner, 'created_by': self.owner, 'workplace': self.workspace, 'name': 'Plan tygodnia'}
        for app, item in (('dashboards', Dashboard.objects.create(**create)), ('filters', SavedTaskFilter.objects.create(**create))):
            with self.subTest(app=app):
                identifier = item.slug if app == 'dashboards' else item.pk
                detail = scoped_workplace_app_path(self.workspace, app, f'{identifier}/')
                edit = self.form_url(detail + 'edit/?return_to=settings')
                values = {'name': item.name, 'revision': item.revision, 'settings_form': '1'}
                for invalid_update in ({'key': 'P1'}, {'name': 'IT', 'key': 'IT'}, {'name': 'I', 'key': 'I'}):
                    response = self.client.post(edit, {**values, **invalid_update})
                    self.assertEqual(response.status_code, 400)
                item.refresh_from_db()
                self.assertEqual(item.key, 'PT')

                response = self.client.post(edit, {**values, 'key': 'plan'})
                self.assertEqual(response.status_code, 200)
                item.refresh_from_db()
                self.assertEqual(item.key, 'PLAN')
                self.assertEqual(self.client.get(detail).status_code, 200)

                response = self.client.post(edit, {**values, 'name': 'Nowy plan tygodnia', 'revision': item.revision})
                self.assertEqual(response.status_code, 200)
                item.refresh_from_db()
                self.assertEqual(item.key, 'PLAN')
                self.assertEqual(self.client.get(detail).status_code, 200)


class CatalogKeyMigrationTests(TransactionTestCase):
    def test_existing_catalogs_receive_keys_without_replacing_references(self):
        executor = MigrationExecutor(connection)
        leaves = executor.loader.graph.leaf_nodes()
        try:
            executor.migrate([('dashboard', '0010_expand_gadget_catalog')])
            loader = MigrationExecutor(connection).loader
            old_apps = loader.project_state(list(loader.applied_migrations)).apps
            User = old_apps.get_model('accounts', 'User')
            Workplace = old_apps.get_model('workplaces', 'Workplace')
            OldDashboard = old_apps.get_model('dashboard', 'Dashboard')
            OldFilter = old_apps.get_model('dashboard', 'SavedTaskFilter')
            owner = User.objects.create(username='old-key-owner', email='old-key@example.test')
            workplace = Workplace.objects.create(owner_id=owner.pk, name='Katalogi', code='w_old_key_test', slug='w_old_key_test')
            identities = {'owner_id': owner.pk, 'created_by_id': owner.pk, 'workplace_id': workplace.pk}
            numeric = OldFilter.objects.create(name='123', query='priority = high', **identities)
            first = OldDashboard.objects.create(name='Marketing', slug='marketing', scope_filter=numeric, **identities)
            second = OldDashboard.objects.create(name='Marketing', slug='marketing-2', **identities)

            MigrationExecutor(connection).migrate(leaves)

            self.assertEqual(Dashboard.objects.get(pk=first.pk).scope_filter_id, numeric.pk)
            self.assertEqual(
                list(Dashboard.objects.order_by('pk').values_list('pk', 'slug', 'key')),
                [(first.pk, 'marketing', 'MAR'), (second.pk, 'marketing-2', 'MARK')],
            )
            migrated_filter = SavedTaskFilter.objects.get(pk=numeric.pk)
            self.assertEqual((migrated_filter.key, migrated_filter.query), ('JD', numeric.query))
        finally:
            MigrationExecutor(connection).migrate(leaves)
