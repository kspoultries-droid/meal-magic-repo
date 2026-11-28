import unittest
from verify_checkout_write_race import validate_manifest


class WriteProbeValidation(unittest.TestCase):
    def config(self):
        return {'authorized_test_data': True, 'concurrency': 30, 'fixtures': [
            {'rpc': 'create_order', 'args': {'_delivery_address': 'QA test destination',
                                           '_delivery_lat': 28.43, '_delivery_lng': 70.30}}]}

    def test_requires_explicit_authorization(self):
        config = self.config()
        config['authorized_test_data'] = False
        with self.assertRaises(ValueError):
            validate_manifest(config)

    def test_rejects_unbounded_load(self):
        config = self.config()
        config['concurrency'] = 31
        with self.assertRaises(ValueError):
            validate_manifest(config)

    def test_rejects_non_checkout_mutations(self):
        config = self.config()
        config['fixtures'][0]['rpc'] = 'admin_pay_vendor'
        with self.assertRaises(ValueError):
            validate_manifest(config)

    def test_rejects_missing_pin(self):
        config = self.config()
        config['fixtures'][0]['args']['_delivery_lat'] = None
        with self.assertRaises(ValueError):
            validate_manifest(config)

    def test_accepts_reviewed_30_request_probe(self):
        self.assertEqual(validate_manifest(self.config())['concurrency'], 30)


if __name__ == '__main__':
    unittest.main()