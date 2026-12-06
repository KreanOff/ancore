from string import ascii_uppercase

from django.test import SimpleTestCase

from .catalog_keys import available_catalog_key, catalog_key_candidates


class CatalogKeyTests(SimpleTestCase):
    def test_suggests_short_uppercase_keys_from_names(self):
        examples = {
            'Marketing': 'MAR',
            '  Żółć Łąka  ': 'ZL',
            'Zarządzanie zadaniami': 'ZZ',
            '123': 'JD',
            'IT': 'I',
            'A B C D E F': 'ABCDE',
            '🧩✨': 'F',
        }
        for name, key in examples.items():
            with self.subTest(name=name):
                self.assertEqual(available_catalog_key(name, fallback='F'), key)

    def test_uses_name_extensions_and_checks_the_whole_valid_namespace(self):
        self.assertEqual(available_catalog_key('Marketing', {'MAR', 'MARK'}), 'MARKE')
        self.assertEqual(set(catalog_key_candidates('IT')), set(ascii_uppercase))
        self.assertIsNone(available_catalog_key('IT', ascii_uppercase))
        self.assertEqual(available_catalog_key('IT', ascii_uppercase, minimum_name_length=False), 'IT')
        self.assertIsNone(available_catalog_key('A'))
        self.assertEqual(available_catalog_key('A', minimum_name_length=False), 'A')
