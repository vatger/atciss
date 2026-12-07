from typing import Any, cast

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import SQLModel

from atciss.app.controllers import gdpr
from atciss.app.models import User
from atciss.app.views.initials import Initials
from atciss.config import settings


class _Result:
    def __init__(self, rows: list[Any]) -> None:
        super().__init__()
        self._rows = rows

    def all(self) -> list[Any]:
        return self._rows


class FakeGdprSession:
    """Minimal `AsyncSession` double: filters stored rows by the `cid` in the
    statement's where clause, and records deletions."""

    def __init__(self, rows: list[SQLModel]) -> None:
        super().__init__()
        self.rows: list[Any] = rows

    def _match(self, statement: Any) -> list[Any]:
        entity = statement.column_descriptions[0]["entity"]
        cid = statement.whereclause.right.value
        return [r for r in self.rows if isinstance(r, entity) and r.cid == cid]

    async def scalar(self, statement: Any) -> Any:
        matches = self._match(statement)
        return matches[0] if matches else None

    async def scalars(self, statement: Any) -> _Result:
        return _Result(self._match(statement))

    async def delete(self, instance: SQLModel) -> None:
        self.rows.remove(instance)


def _session(rows: list[SQLModel]) -> AsyncSession:
    return cast("AsyncSession", FakeGdprSession(rows))


def _token(value: str) -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=value)


@pytest.fixture(autouse=True)
def gdpr_token(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "GDPR_API_TOKEN", "secret")


def _rows() -> list[SQLModel]:
    return [
        User(cid="1234", name="Max Mustermann", rating="C1"),
        User(cid="9999", name="Other Person", rating="S2"),
        Initials(cid="1234", fir="EDGG", initials="MM"),
        Initials(cid="1234", fir="EDMM", initials="MX"),
        Initials(cid="9999", fir="EDGG", initials="OP"),
    ]


async def test_get_requires_configured_token(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "GDPR_API_TOKEN", "invalid")
    with pytest.raises(HTTPException) as exc:
        _ = await gdpr.get_user_data(_token("invalid"), 1234, _session(_rows()))
    assert exc.value.status_code == 503


async def test_get_rejects_wrong_token() -> None:
    with pytest.raises(HTTPException) as exc:
        _ = await gdpr.get_user_data(_token("nope"), 1234, _session(_rows()))
    assert exc.value.status_code == 401


async def test_get_returns_user_and_all_initials() -> None:
    export = await gdpr.get_user_data(_token("secret"), 1234, _session(_rows()))

    assert export.cid == "1234"
    assert export.user is not None
    assert export.user.name == "Max Mustermann"
    assert {i.fir for i in export.initials} == {"EDGG", "EDMM"}
    assert all(i.cid == "1234" for i in export.initials)


async def test_get_unknown_cid_is_empty() -> None:
    export = await gdpr.get_user_data(_token("secret"), 4242, _session(_rows()))

    assert export.user is None
    assert export.initials == []


async def test_delete_removes_all_initials() -> None:
    rows = _rows()
    result = await gdpr.delete_user(_token("secret"), 1234, _session(rows))

    assert result == {"status": "ok", "data_removed": "true"}
    assert [r.cid for r in rows] == ["9999", "9999"]  # type: ignore[attr-defined]
