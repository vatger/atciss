from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from loguru import logger
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from atciss.app.models import User, UserBase
from atciss.app.utils.db import get_session
from atciss.app.views.initials import Initials, InitialsBase
from atciss.config import settings

router = APIRouter()
token_scheme = HTTPBearer()


class UserDataExport(BaseModel):
    cid: str
    user: UserBase | None
    initials: list[InitialsBase]


def check_gdpr_token(bearer_token: HTTPAuthorizationCredentials) -> None:
    if settings.GDPR_API_TOKEN == "invalid":
        raise HTTPException(status_code=503, detail="No API token configured, refusing to continue")

    if not bearer_token.credentials == settings.GDPR_API_TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")


@router.get(
    "/admin/userdata/{cid}",
)
async def get_user_data(
    bearer_token: Annotated[HTTPAuthorizationCredentials, Depends(token_scheme)],
    cid: int,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> UserDataExport:
    check_gdpr_token(bearer_token)

    user = await session.scalar(select(User).where(User.cid == str(cid)))
    initials = (await session.scalars(select(Initials).where(Initials.cid == str(cid)))).all()

    logger.info(
        f"GDPR export. CID: {cid}, User: {user is not None}, Initials: {len(initials)}",
    )
    return UserDataExport(
        cid=str(cid),
        user=UserBase.model_validate(user.model_dump()) if user is not None else None,
        initials=[InitialsBase.model_validate(i.model_dump()) for i in initials],
    )


@router.delete(
    "/admin/userdata/{cid}",
)
async def delete_user(
    bearer_token: Annotated[HTTPAuthorizationCredentials, Depends(token_scheme)],
    cid: int,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> dict[str, str]:
    check_gdpr_token(bearer_token)

    user = await session.scalar(select(User).where(User.cid == str(cid)))
    user_deleted = False
    if user is not None:
        user_deleted = True
        await session.delete(user)

    initials = (await session.scalars(select(Initials).where(Initials.cid == str(cid)))).all()
    for initial in initials:
        await session.delete(initial)
    initial_deleted = len(initials) > 0

    logger.info(f"GDPR done. CID: {cid}, User: {user_deleted}, Initials: {initial_deleted}")
    return {"status": "ok", "data_removed": "true" if user_deleted or initial_deleted else "false"}
