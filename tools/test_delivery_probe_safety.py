import unittest
from verify_delivery_read_load import permits_read

class ProbeSafetyTests(unittest.TestCase):
    def test_all_order_and_rider_writes_are_blocked(self):
        for method in ('POST', 'PATCH', 'PUT', 'DELETE'):
            for path in ('/rest/v1/orders', '/rest/v1/riders', '/rest/v1/grocery_cart_orders'):
                self.assertFalse(permits_read(method, 'https://backend.test' + path))

    def test_dispatch_acceptance_completion_and_money_rpcs_are_blocked(self):
        for name in ('dispatch_next_rider', 'accept_delivery_offer', 'rider_delivery_action',
                     'credit_wallet', 'admin_force_assign_rider', 'create_order'):
            self.assertFalse(permits_read('POST', 'https://backend.test/rest/v1/rpc/' + name))

    def test_reviewed_read_only_posts_are_permitted(self):
        for path in ('/rest/v1/rpc/has_role', '/rest/v1/rpc/my_permissions',
                     '/rest/v1/rpc/get_delivery_route_context', '/functions/v1/delivery-route'):
            self.assertTrue(permits_read('POST', 'https://backend.test' + path))

    def test_unknown_posts_and_lookalike_rpc_paths_are_blocked(self):
        self.assertFalse(permits_read('POST', 'https://backend.test/functions/v1/delivery-jobs'))
        self.assertFalse(permits_read('POST', 'https://backend.test/rest/v1/rpc/has_role_extra'))
        self.assertFalse(permits_read('DELETE', 'https://backend.test/rest/v1/rpc/has_role'))

if __name__ == '__main__':
    unittest.main()