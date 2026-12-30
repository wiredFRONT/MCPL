"""MCPL draft: every measurement event is a CloudEvent (specversion 1.0, structured JSON).

UPSTREAM (research): CloudEvents requires `id`, `source`, `specversion` and `type`; context attributes are
scalars only; extension attribute names are lowercase letters and digits; `data` carries the payload.

MCPL: `type` is TYPE_PREFIX plus the event name. `subject` is the action name. `environment`, `audience` and
`session` are extension attributes, so a router can filter on them without opening `data`. Everything
else, including every list and map, is in `data`.
"""
import datetime
import uuid

from extensions.contract import EVENTS

# Read from the contract, so the Python and JavaScript sides cannot disagree.
SPECVERSION = EVENTS["specversion"]
TYPE_PREFIX = EVENTS["type_prefix"]
DEFAULT_SOURCE = EVENTS["default_source"]
DATA_SCHEMA = EVENTS["data_schema"]


def envelope(event, action, environment, *, source=None, audience=None, session=None, data=None):
    """Return one CloudEvent. `data` must hold no proposal value, no message text and no person identifier."""
    out = {"specversion": SPECVERSION, "id": str(uuid.uuid4()), "source": source or DEFAULT_SOURCE,
           "type": TYPE_PREFIX + event, "time": datetime.datetime.now(datetime.timezone.utc).isoformat(),
           "subject": action, "datacontenttype": "application/json", "environment": environment}
    if audience:
        out["audience"] = audience
    if session:
        out["session"] = session
    out["data"] = {"schema": DATA_SCHEMA, **(data or {})}
    return out


def name(event):
    """The MCPL event name of a CloudEvent, for example proposal.decided."""
    return event["type"][len(TYPE_PREFIX):]
