"""Offline: the Python ownership lookup never falls back to today's owner."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import ownership as O  # noqa: E402


class OwnershipRegister(unittest.TestCase):
    def test_2010_champion(self):
        self.assertEqual(O.champion_of(2010), "Tom Roussin")
        self.assertNotEqual(O.champion_of(2010), "Keith Creelman")
        self.assertEqual(O.titles("Keith Creelman"), [])
        self.assertEqual(O.finals_played("Keith Creelman"), [2013, 2019])

    def test_same_id_different_owner(self):
        self.assertEqual(O.owner_of(2010, "0008"), "Tom Roussin")
        self.assertEqual(O.owner_of(2011, 8), "Keith Creelman")

    def test_missing_owner_raises(self):
        for season, fid in ((2009, "0008"), (2010, "0013")):
            with self.assertRaises(O.OwnershipError):
                O.owner_of(season, fid)

    def test_one_person_one_name(self):
        self.assertEqual(O.canonical_owner("David Murray"), "Dave Murray")


if __name__ == "__main__":
    unittest.main()
