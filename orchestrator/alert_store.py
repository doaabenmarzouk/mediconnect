import threading
from collections import deque


class AlertStore:
    """Garde les N dernières alertes reçues (thread-safe, en mémoire)."""

    def __init__(self, maxlen: int = 300):
        self._items = deque(maxlen=maxlen)
        self._lock = threading.Lock()

    def add(self, alerte: dict) -> None:
        with self._lock:
            self._items.append(dict(alerte))

    def latest(self, limit: int = 50, patient_id: str | None = None) -> list[dict]:
        with self._lock:
            items = list(self._items)
        if patient_id:
            items = [a for a in items if str(a.get("patient_id")) == patient_id]
        return list(reversed(items))[:limit]  # plus récentes en premier


store = AlertStore()