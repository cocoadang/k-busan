import unittest

from apt_flow_historical_stock import HistoricalRepresentative, historical_observation, historical_sample


class HistoricalSampleTest(unittest.TestCase):
    def representative(self, identifier, peak, homes=550, coordinates=(37.48, 126.99), sales=1):
        return HistoricalRepresentative(identifier, identifier, homes, coordinates, peak, sales)

    def test_keeps_the_largest_supported_group_with_a_stable_price_preference(self):
        sample = historical_sample([
            self.representative("too-high", 2000),
            self.representative("too-far", 1200, coordinates=(37.52, 126.99)),
            self.representative("too-big", 1100, homes=4300),
            self.representative("too-small", 1100, homes=399),
            self.representative("a", 1000, sales=3),
            self.representative("b", 950),
            self.representative("c", 900),
            self.representative("d", 850),
            self.representative("e", 800),
            self.representative("f", 700),
        ])
        self.assertEqual([row.id for row in sample], ["a", "b", "c", "d", "e"])
        self.assertEqual(historical_observation(sample)[0], [900, 7])

    def test_single_verified_substitute_uses_its_exact_unit_price(self):
        original = self.representative("a", 1234.567)
        sample = historical_sample([original, self.representative("a", 1000)])
        self.assertEqual(sample, [original])
        self.assertEqual(historical_observation(sample), ([1234.567, 1], [["a", "a", 550]]))
