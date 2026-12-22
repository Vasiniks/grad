import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "pipeline"))
import build as B


class Effort(unittest.TestCase):
    def test_setting_of(self):
        for v, want in {"gpt-6_max": "max", "gpt-6_promax": "pro-max", "claude_32K": "32K", "gemini_16k": "16K",
                        "DeepSeek_thinking": "thinking", "gpt-6_unknown": None, "kimi-k2": None}.items():
            self.assertEqual(B.setting_of(v), want, v)

    def test_order_runs_from_least_to_most_thinking(self):
        got = sorted([None, "max", "pro-max", "none", "xhigh", "low"], key=B.setting_order)
        self.assertEqual(got, ["none", "low", "xhigh", "max", "pro-max", None])

    def test_score_setting_is_the_commonest_best(self):
        runs = {"a": {"max": (9, ""), "low": (5, "")}, "b": {"max": (9, "")}, "c": {"high": (7, ""), "max": (7, "")},
                "d": {None: (8, "")}, "skipped": {"low": (9, "")}}
        self.assertEqual(B.score_setting(runs, {"a", "b", "c", "d"}), "max")
        self.assertIsNone(B.score_setting({"a": {"none": (1, "")}, **{k: {None: (1, "")} for k in "bcd"}}, set("abcd")))
        self.assertIsNone(B.score_setting({"d": {None: (8, "")}}, {"d"}))


if __name__ == "__main__":
    unittest.main()
