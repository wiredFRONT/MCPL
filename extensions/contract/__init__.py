"""MCPL. The shared words and default numbers, read from contract.json. Python code imports from here, never retypes them."""
import json
import pathlib

CONTRACT = json.loads((pathlib.Path(__file__).parent / "contract.json").read_text())
EVENTS = CONTRACT["events"]
DEFAULTS = CONTRACT["defaults"]
