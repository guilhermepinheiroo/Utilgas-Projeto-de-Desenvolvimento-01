from functools import lru_cache

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client

from app.core.config import settings

bearer = HTTPBearer()


@lru_cache
def get_db() -> Client:
    """Cliente Supabase com a service role key (acesso total, só no servidor)."""
    return create_client(settings.supabase_url, settings.supabase_service_key)


def get_current_user(
    cred: HTTPAuthorizationCredentials = Depends(bearer),
    db: Client = Depends(get_db),
) -> dict:
    """Valida o token do Supabase Auth e devolve o perfil do usuário."""
    try:
        user = db.auth.get_user(cred.credentials).user
    except Exception:
        user = None
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token inválido ou expirado")

    rows = db.table("perfis").select("*").eq("id", user.id).limit(1).execute().data
    if not rows:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Usuário sem perfil ativo")
    perfil = rows[0]
    status_acesso = perfil.get("status_acesso", "aprovado")
    if status_acesso != "aprovado" or not perfil["ativo"]:
        if status_acesso == "pendente":
            detalhe = "Cadastro aguardando aprovação de um administrador"
        elif status_acesso == "recusado":
            detalhe = "Acesso recusado por um administrador"
        else:
            detalhe = "Usuário sem perfil ativo"
        raise HTTPException(status.HTTP_403_FORBIDDEN, detalhe)
    return perfil


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user["papel"] != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Apenas administradores")
    return user
