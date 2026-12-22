begin;

create schema if not exists gwj_private;
revoke all on schema gwj_private from public, anon, authenticated;
grant usage on schema gwj_private to supabase_auth_admin;

create table gwj_private.mcp_client (
  client_id uuid primary key,
  audience text not null check (audience like 'https://%')
);
revoke all on gwj_private.mcp_client from public, anon, authenticated;
grant select on gwj_private.mcp_client to supabase_auth_admin;

-- Use a registered ChatGPT OAuth client exclusively for the MCP resource.
-- Ordinary Grow with Jonny app sessions retain their existing claims.
create function public.gwj_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  target text;
begin
  select audience into target from gwj_private.mcp_client
  where client_id::text = coalesce(event->>'client_id', event->'claims'->>'client_id');
  if target is null then
    return event;
  end if;
  return jsonb_set(event, '{claims}', event->'claims' ||
    jsonb_build_object('aud', target, 'gwj_scope', 'read'));
end;
$$;
revoke execute on function public.gwj_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.gwj_access_token_hook(jsonb) to supabase_auth_admin;

commit;
