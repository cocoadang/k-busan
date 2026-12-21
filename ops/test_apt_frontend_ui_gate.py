"""Exercise the Apt split-bundle production gate without a deployment or network."""
import unittest
from unittest.mock import patch

from deploy_apt_production import verify_apt_finder_ui


ENTRY = "/assets/apt-main.js"
FINDER = 'const controls=["아파트 찾기","최대 매매가 (억 원)","회사 위치 추가","아파트 목록"];'
MENU = '''
const menu=[
  {href:"/",label:"내집 찾기",active:true},
  {href:"/?view=map",label:"지도"},
  {label:"정비사업",href:"/?view=redevelopment"}
];
'''


class AptFrontendUiGateTests(unittest.TestCase):
    def test_follows_only_static_same_origin_dependencies_and_deduplicates(self):
        assets = {
            "/assets/layout.js": 'import "./menu.js";import "./common.js";',
            "/assets/menu.js": 'import "./layout.js";' + MENU,
            "/assets/common.js": 'export const value = 1;',
        }
        source = ('import{L}from"./layout.js";import"/assets/common.js";'
                  'import "./common.js";' + FINDER
                  + 'const lazy = () => import("./unrelated.js");')
        with patch("deploy_apt_production.read", side_effect=lambda _origin, path: assets[path].encode()) as read:
            verify_apt_finder_ui("https://candidate.invalid", ENTRY, source)
        self.assertCountEqual([args[1] for args, _ in read.call_args_list], assets)

    def test_fails_on_wrong_navigation_link_even_with_a_matching_label_elsewhere(self):
        menu = MENU.replace('href:"/?view=map"', 'href:"/?view=tiers"') + 'const heading="지도";'
        with patch("deploy_apt_production.read", return_value=menu.encode()):
            with self.assertRaisesRegex(RuntimeError, "Apt navigation link is missing: 지도"):
                verify_apt_finder_ui("https://candidate.invalid", ENTRY, 'import"./layout.js";' + FINDER)

    def test_rejects_mortgage_ui_in_shared_static_module(self):
        with patch("deploy_apt_production.read", return_value=(MENU + 'const input="대출금 (억 원)";').encode()):
            with self.assertRaisesRegex(RuntimeError, "Removed Apt mortgage calculator UI"):
                verify_apt_finder_ui("https://candidate.invalid", ENTRY, 'import"./layout.js";' + FINDER)

    def test_finder_controls_must_still_be_part_of_entry(self):
        with patch("deploy_apt_production.read", return_value=(MENU + FINDER).encode()):
            with self.assertRaisesRegex(RuntimeError, "Apt max-price search entry is missing:"):
                verify_apt_finder_ui("https://candidate.invalid", ENTRY, 'import"./layout.js";')


if __name__ == "__main__":
    unittest.main()
