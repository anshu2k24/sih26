"""
Re-exports Supabase client utilities for auth module compatibility.
"""
from ertmac.auth.supabase_client import get_supabase_admin

get_supabase_client = get_supabase_admin

__all__ = ["get_supabase_client", "get_supabase_admin"]
