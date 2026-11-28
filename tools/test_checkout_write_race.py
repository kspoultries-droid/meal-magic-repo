import unittest
from verify_checkout_write_race import assert_integrity, validate_manifest


class WriteProbeValidation(unittest.TestCase):
    def config(self):
        return {'authorized_test_data': True, 'concurrency': 30, 'expected_successes': 1, 'fixtures': [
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

    def result(self, successes):
        return {'requests': [
            {'ok': True, 'id': f'qa-order-{i}'} for i in range(successes)
        ] + [{'ok': False, 'error': 'زیادہ سے زیادہ 2 آرڈر'} for _ in range(30 - successes)]}

    def test_requires_reviewed_remaining_slots(self):
        config = self.config()
        del config['expected_successes']
        with self.assertRaises(ValueError):
            validate_manifest(config)

    def test_rejects_impossible_remaining_slots(self):
        config = self.config()
        config['expected_successes'] = 31
        with self.assertRaises(ValueError):
            validate_manifest(config)

    def test_one_slot_allows_exactly_one_success(self):
        assert_integrity(self.config(), self.result(1))

    def test_proven_13_success_race_stops_escalation(self):
        with self.assertRaises(AssertionError):
            assert_integrity(self.config(), self.result(13))

    def test_zero_success_is_not_a_valid_one_slot_result(self):
        with self.assertRaises(AssertionError):
            assert_integrity(self.config(), self.result(0))

    def test_unrelated_error_is_not_limit_enforcement(self):
        result = self.result(1)
        result['requests'][1]['error'] = 'network timeout'
        with self.assertRaises(AssertionError):
            assert_integrity(self.config(), result)

    def test_incomplete_evidence_is_rejected(self):
        result = self.result(1)
        result['requests'].pop()
        with self.assertRaises(AssertionError):
            assert_integrity(self.config(), result)

    def test_missing_returned_id_preserves_cleanup_requirement(self):
        result = self.result(1)
        result['requests'][0]['id'] = None
        with self.assertRaises(AssertionError):
            assert_integrity(self.config(), result)

    def test_duplicate_ids_do_not_prove_distinct_orders(self):
        config = self.config()
        config['expected_successes'] = 2
        result = self.result(2)
        result['requests'][1]['id'] = result['requests'][0]['id']
        with self.assertRaises(AssertionError):
            assert_integrity(config, result)

if __name__ == '__main__':
    unittest.main()